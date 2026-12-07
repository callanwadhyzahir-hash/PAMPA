import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../../database/prisma.service';
import { parsePhotos } from '../../apple/devices/device-photos.service';
import { deviceCode, deviceLabel } from '../../apple/shared/devices';
import { currentUsdRate, money } from '../../apple/shared/exchange-rate';
import { ensureInternalProduct } from '../../apple/shared/internal-products';
import type { TransactionClient } from '../../inventory/stock/repositories/stock.repository';

/** Catalog fields this service needs (subset of findBySlugPublic). */
export interface DeviceStoreCatalog {
  company_id: string;
  show_devices: boolean;
  show_prices: boolean;
  show_availability: boolean;
}

const NEW_CONDITIONS = ['NEW_SEALED', 'NEW_OPEN'];
const MAX_LISTED_DEVICES = 2000;
const LOW_STOCK_UNITS = 2;
const MAX_PUBLIC_QUANTITY = 5;

const CONDITION_LABELS: Record<string, string> = {
  NEW_SEALED: 'Nuevo sellado',
  NEW_OPEN: 'Nuevo abierto',
  USED: 'Usado',
  REFURBISHED: 'Reacondicionado',
};

const listingDeviceSelect = {
  id: true,
  model: true,
  capacity: true,
  color: true,
  condition: true,
  grade: true,
  battery_health: true,
  price_usd: true,
  photos: true,
  created_at: true,
  // Internal only (order line code for the seller); never in toListing().
  imei: true,
  serial_number: true,
} satisfies Prisma.deviceSelect;

type ListingDevice = Prisma.deviceGetPayload<{
  select: typeof listingDeviceSelect;
}>;

interface GroupKey {
  model: string;
  capacity: string | null;
  color: string | null;
  condition: string;
  priceUsd: string;
}

export interface PublicDeviceListing {
  id: string;
  kind: 'GROUP' | 'UNIT';
  title: string;
  model: string;
  capacity: string | null;
  color: string | null;
  condition: string;
  conditionLabel: string;
  grade: string | null;
  batteryHealth: number | null;
  priceArs: string | null;
  priceUsd: string | null;
  /** Same scale as products (never the exact count); null when hidden. */
  availability: 'AVAILABLE' | 'LOW_STOCK' | null;
  /** Max units a buyer may add, capped so it doesn't reveal the stock. */
  maxQuantity: number;
  photos: string[];
}

export interface DeviceOrderLine {
  listingId: string;
  quantity: number;
}

export interface ReservedDeviceItem {
  deviceId: string;
  productId: string;
  productName: string;
  productCode: string;
  unitPrice: Prisma.Decimal;
}

/**
 * IMEI devices in the online store, Mercado Libre style:
 * - new units (sealed/open) are grouped by model + capacity + color +
 *   condition + price, stock = number of IMEIs;
 * - used/refurbished units are listed one by one (battery, grade, photos).
 * Listings are computed on the fly from device rows; nothing to sync.
 * Prices are USD, shown and charged in ARS at the latest company rate.
 */
@Injectable()
export class StorefrontDevicesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(catalog: DeviceStoreCatalog): Promise<PublicDeviceListing[]> {
    if (!catalog.show_devices) return [];
    const rate = await currentUsdRate(this.prisma, catalog.company_id);
    // Without a rate there is no ARS price to charge: hide devices rather
    // than show something the buyer can't pay.
    if (!rate) return [];
    const devices = await this.prisma.device.findMany({
      where: this.availableWhere(catalog.company_id),
      orderBy: [{ price_usd: 'desc' }, { created_at: 'asc' }],
      take: MAX_LISTED_DEVICES,
      select: listingDeviceSelect,
    });

    const groups = new Map<string, ListingDevice[]>();
    for (const device of devices) {
      const id = this.listingId(device);
      const bucket = groups.get(id);
      if (bucket) bucket.push(device);
      else groups.set(id, [device]);
    }
    return [...groups.entries()].map(([id, units]) =>
      this.toListing(catalog, rate, id, units),
    );
  }

  async get(
    catalog: DeviceStoreCatalog,
    listingId: string,
  ): Promise<PublicDeviceListing> {
    if (!catalog.show_devices) throw this.notFound();
    const rate = await currentUsdRate(this.prisma, catalog.company_id);
    if (!rate) throw this.notFound();
    const units = await this.findUnits(
      this.prisma,
      catalog.company_id,
      listingId,
      MAX_LISTED_DEVICES,
    );
    if (!units.length) throw this.notFound();
    return this.toListing(catalog, rate, listingId, units);
  }

  /** ARS value and units of device lines, for shipping quotes (no reservation). */
  async quote(
    catalog: DeviceStoreCatalog,
    lines: DeviceOrderLine[],
  ): Promise<{ subtotal: number; units: number }> {
    if (!lines.length || !catalog.show_devices)
      return { subtotal: 0, units: 0 };
    const rate = await currentUsdRate(this.prisma, catalog.company_id);
    if (!rate) return { subtotal: 0, units: 0 };
    let subtotal = 0;
    let units = 0;
    for (const line of lines) {
      const found = await this.findUnits(
        this.prisma,
        catalog.company_id,
        line.listingId,
        line.quantity,
      );
      units += found.length;
      for (const unit of found) {
        subtotal += money(unit.price_usd.mul(rate)).toNumber();
      }
    }
    return { subtotal, units };
  }

  /**
   * Reserves concrete units for a web order (IN_STOCK → RESERVED) inside the
   * order transaction. The conditional updateMany is the lock: if a
   * concurrent order took a unit first, fewer rows match and the whole
   * order rolls back with ITEMS_UNAVAILABLE.
   */
  async reserve(
    tx: TransactionClient,
    catalog: DeviceStoreCatalog,
    lines: DeviceOrderLine[],
  ): Promise<ReservedDeviceItem[]> {
    if (!lines.length) return [];
    if (!catalog.show_devices) throw this.unavailable(lines);
    if (new Set(lines.map((line) => line.listingId)).size !== lines.length) {
      throw new ConflictException(
        'Cada equipo debe aparecer una sola vez en el pedido.',
      );
    }
    const rate = await currentUsdRate(tx, catalog.company_id);
    if (!rate) throw this.unavailable(lines);
    const productId = await ensureInternalProduct(
      tx,
      catalog.company_id,
      'DEVICE',
    );

    const reserved: ReservedDeviceItem[] = [];
    const unavailable: string[] = [];
    for (const line of lines) {
      const units = await this.findUnits(
        tx,
        catalog.company_id,
        line.listingId,
        line.quantity,
      );
      if (units.length < line.quantity) {
        unavailable.push(line.listingId);
        continue;
      }
      const ids = units.map((unit) => unit.id);
      const claimed = await tx.device.updateMany({
        where: {
          id: { in: ids },
          company_id: catalog.company_id,
          status: 'IN_STOCK',
          hidden_from_store: false,
        },
        data: { status: 'RESERVED', updated_at: new Date() },
      });
      if (claimed.count !== ids.length) {
        unavailable.push(line.listingId);
        continue;
      }
      for (const unit of units) {
        reserved.push({
          deviceId: unit.id,
          productId,
          productName: deviceLabel(unit).slice(0, 200),
          productCode: deviceCode(unit).slice(0, 50),
          unitPrice: money(unit.price_usd.mul(rate)),
        });
      }
    }
    if (unavailable.length) throw this.unavailable(unavailable);
    return reserved;
  }

  /** Audit trail on each reserved unit, once the order number exists. */
  async logReservation(
    tx: TransactionClient,
    companyId: string,
    deviceIds: string[],
    orderNumber: string,
  ) {
    if (!deviceIds.length) return;
    await tx.device_event.createMany({
      data: deviceIds.map((id) => ({
        company_id: companyId,
        device_id: id,
        event_type: 'STATUS',
        description: `Reservado por el pedido web ${orderNumber}`,
      })),
    });
  }

  /** Back to stock when the seller rejects the order. */
  async release(
    tx: TransactionClient,
    companyId: string,
    orderId: string,
    reason: string,
  ): Promise<number> {
    const items = await tx.catalog_order_item.findMany({
      where: {
        order_id: orderId,
        company_id: companyId,
        device_id: { not: null },
      },
      select: { device_id: true },
    });
    const ids = items.map((item) => item.device_id!);
    if (!ids.length) return 0;
    const released = await tx.device.findMany({
      where: { id: { in: ids }, company_id: companyId, status: 'RESERVED' },
      select: { id: true },
    });
    if (!released.length) return 0;
    await tx.device.updateMany({
      where: { id: { in: released.map((d) => d.id) }, status: 'RESERVED' },
      data: { status: 'IN_STOCK', updated_at: new Date() },
    });
    await tx.device_event.createMany({
      data: released.map((device) => ({
        company_id: companyId,
        device_id: device.id,
        event_type: 'STATUS',
        description: reason,
      })),
    });
    return released.length;
  }

  // ---------------------------------------------------------------------

  private availableWhere(companyId: string): Prisma.deviceWhereInput {
    return {
      company_id: companyId,
      status: 'IN_STOCK',
      hidden_from_store: false,
      price_usd: { gt: 0 },
    };
  }

  /** Units behind a listing, cheapest-first is irrelevant (same price): FIFO. */
  private async findUnits(
    client: TransactionClient | PrismaService,
    companyId: string,
    listingId: string,
    take: number,
  ): Promise<ListingDevice[]> {
    const where = this.availableWhere(companyId);
    if (listingId.startsWith('u.')) {
      const id = listingId.slice(2);
      if (!/^[0-9a-f-]{36}$/i.test(id)) return [];
      return client.device.findMany({
        where: { ...where, id, condition: { notIn: NEW_CONDITIONS } },
        select: listingDeviceSelect,
      });
    }
    const key = this.decodeGroup(listingId);
    if (!key) return [];
    return client.device.findMany({
      where: {
        ...where,
        model: key.model,
        capacity: key.capacity,
        color: key.color,
        condition: key.condition,
        price_usd: new Prisma.Decimal(key.priceUsd),
      },
      orderBy: { created_at: 'asc' },
      take,
      select: listingDeviceSelect,
    });
  }

  private listingId(device: ListingDevice): string {
    if (!NEW_CONDITIONS.includes(device.condition)) return `u.${device.id}`;
    const key: GroupKey = {
      model: device.model,
      capacity: device.capacity,
      color: device.color,
      condition: device.condition,
      priceUsd: device.price_usd.toFixed(2),
    };
    return `n.${Buffer.from(JSON.stringify(key)).toString('base64url')}`;
  }

  private decodeGroup(listingId: string): GroupKey | null {
    if (!listingId.startsWith('n.') || listingId.length > 600) return null;
    try {
      const key = JSON.parse(
        Buffer.from(listingId.slice(2), 'base64url').toString('utf8'),
      ) as Partial<GroupKey>;
      if (
        typeof key.model !== 'string' ||
        typeof key.condition !== 'string' ||
        !NEW_CONDITIONS.includes(key.condition) ||
        typeof key.priceUsd !== 'string' ||
        !/^\d+(\.\d{1,2})?$/.test(key.priceUsd)
      ) {
        return null;
      }
      return {
        model: key.model,
        capacity: typeof key.capacity === 'string' ? key.capacity : null,
        color: typeof key.color === 'string' ? key.color : null,
        condition: key.condition,
        priceUsd: key.priceUsd,
      };
    } catch {
      return null;
    }
  }

  private toListing(
    catalog: DeviceStoreCatalog,
    rate: Prisma.Decimal,
    id: string,
    units: ListingDevice[],
  ): PublicDeviceListing {
    const first = units[0];
    const isGroup = id.startsWith('n.');
    const photos = (
      units
        .map((unit) => parsePhotos(unit.photos))
        .find((list) => list.length) ?? []
    ).map((photo) => photo.url);
    return {
      id,
      kind: isGroup ? 'GROUP' : 'UNIT',
      title: [first.model, first.capacity, first.color]
        .filter(Boolean)
        .join(' '),
      model: first.model,
      capacity: first.capacity,
      color: first.color,
      condition: first.condition,
      conditionLabel: CONDITION_LABELS[first.condition] ?? first.condition,
      grade: isGroup ? null : first.grade,
      batteryHealth: isGroup ? null : first.battery_health,
      priceArs: catalog.show_prices
        ? money(first.price_usd.mul(rate)).toFixed(2)
        : null,
      priceUsd: catalog.show_prices ? first.price_usd.toFixed(2) : null,
      availability: catalog.show_availability
        ? units.length <= LOW_STOCK_UNITS
          ? 'LOW_STOCK'
          : 'AVAILABLE'
        : null,
      maxQuantity: Math.min(units.length, MAX_PUBLIC_QUANTITY),
      photos,
    };
  }

  private notFound() {
    return new NotFoundException('Equipo no disponible.');
  }

  private unavailable(listingIds: Array<string | DeviceOrderLine>) {
    return new ConflictException({
      message:
        'Algunos equipos de tu pedido ya no están disponibles. Revisá tu carrito.',
      details: {
        code: 'ITEMS_UNAVAILABLE',
        unavailableDeviceListingIds: listingIds.map((item) =>
          typeof item === 'string' ? item : item.listingId,
        ),
      },
    });
  }
}
