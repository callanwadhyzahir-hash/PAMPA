import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../../database/prisma.service';
import { canSeeCosts } from '../../../common/interceptors/cost-visibility.interceptor';
import type { SecurityContext } from '../../auth/types/security-context';
import type { TransactionClient } from '../../inventory/stock/repositories/stock.repository';
import { normalizeImei } from '../shared/imei';
import {
  BulkCreateDevicesDto,
  ChangeDeviceStatusDto,
  CreateDeviceDto,
  UpdateDeviceDto,
} from './dto/device.dto';

const STATUS_LABELS: Record<string, string> = {
  IN_STOCK: 'En stock',
  RESERVED: 'Reservado',
  SOLD: 'Vendido',
  IN_REPAIR: 'En servicio técnico',
  RETURNED: 'Devuelto',
};

export const deviceListSelect = {
  id: true,
  imei: true,
  serial_number: true,
  model: true,
  capacity: true,
  color: true,
  condition: true,
  grade: true,
  battery_health: true,
  cost_usd: true,
  price_usd: true,
  wholesale_price_usd: true,
  status: true,
  origin: true,
  supplier: true,
  warranty_days: true,
  sold_at: true,
  sold_price_usd: true,
  warranty_until: true,
  photos: true,
  hidden_from_store: true,
  created_at: true,
  warehouse: { select: { id: true, name: true } },
} satisfies Prisma.deviceSelect;

@Injectable()
export class DevicesService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(
    context: SecurityContext,
    filters: { status?: string; search?: string; condition?: string },
  ) {
    const search = filters.search?.trim();
    const digits = search ? normalizeImei(search) : '';
    return this.prisma.device.findMany({
      where: {
        company_id: context.companyId,
        ...(filters.status === 'ON_HAND'
          ? { status: { in: ['IN_STOCK', 'RESERVED', 'IN_REPAIR'] } }
          : filters.status
            ? { status: filters.status }
            : {}),
        ...(filters.condition ? { condition: filters.condition } : {}),
        ...(search
          ? {
              OR: [
                { model: { contains: search, mode: 'insensitive' as const } },
                { color: { contains: search, mode: 'insensitive' as const } },
                {
                  serial_number: {
                    contains: search,
                    mode: 'insensitive' as const,
                  },
                },
                ...(digits.length >= 4 ? [{ imei: { contains: digits } }] : []),
              ],
            }
          : {}),
      },
      orderBy: [{ created_at: 'desc' }],
      take: 500,
      select: deviceListSelect,
    });
  }

  async findOne(context: SecurityContext, id: string) {
    const device = await this.prisma.device.findFirst({
      where: { id, company_id: context.companyId },
      select: {
        ...deviceListSelect,
        notes: true,
        sold_rate: true,
        updated_at: true,
        sale: {
          select: {
            id: true,
            sale_number: true,
            sale_date: true,
            status: true,
            client: {
              select: {
                id: true,
                first_name: true,
                last_name: true,
                business_name: true,
                phone: true,
              },
            },
          },
        },
        trade_in_payment: { select: { id: true, sale_id: true } },
        device_event: {
          orderBy: { created_at: 'desc' },
          select: {
            id: true,
            event_type: true,
            description: true,
            created_at: true,
          },
        },
        repair_order: {
          orderBy: { created_at: 'desc' },
          select: {
            id: true,
            order_number: true,
            status: true,
            reported_issue: true,
            created_at: true,
          },
        },
      },
    });
    if (!device) throw new NotFoundException('Equipo no encontrado.');
    return device;
  }

  /**
   * Warranty / history check: every unit and repair ever recorded with this
   * IMEI or serial, whatever its current status.
   */
  async lookup(context: SecurityContext, term: string) {
    const value = term.trim();
    if (value.length < 4) {
      throw new BadRequestException('Ingresá un IMEI o número de serie.');
    }
    const digits = normalizeImei(value);
    const identity = [
      ...(digits.length >= 4 ? [{ imei: digits }] : []),
      { serial_number: { equals: value, mode: 'insensitive' as const } },
    ];
    const [devices, repairs] = await Promise.all([
      this.prisma.device.findMany({
        where: { company_id: context.companyId, OR: identity },
        orderBy: { created_at: 'desc' },
        select: {
          ...deviceListSelect,
          sale: {
            select: {
              id: true,
              sale_number: true,
              client: {
                select: {
                  first_name: true,
                  last_name: true,
                  business_name: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.repair_order.findMany({
        where: {
          company_id: context.companyId,
          ...(digits.length >= 4 ? { imei: digits } : { id: undefined }),
        },
        orderBy: { created_at: 'desc' },
        select: {
          id: true,
          order_number: true,
          status: true,
          device_model: true,
          reported_issue: true,
          customer_name: true,
          is_warranty: true,
          received_at: true,
          delivered_at: true,
          warranty_days: true,
        },
      }),
    ]);
    return {
      devices,
      repairs: digits.length >= 4 ? repairs : [],
    };
  }

  async create(context: SecurityContext, input: CreateDeviceDto) {
    return this.prisma.$transaction(async (tx) => {
      const device = await this.insert(tx, context, input);
      return device;
    });
  }

  async bulkCreate(context: SecurityContext, input: BulkCreateDevicesDto) {
    const seen = new Set<string>();
    input.devices.forEach((device, index) => {
      if (!device.imei) return;
      if (seen.has(device.imei)) {
        throw new ConflictException(
          `Fila ${index + 1}: el IMEI ${device.imei} está repetido en la importación.`,
        );
      }
      seen.add(device.imei);
    });
    return this.prisma.$transaction(
      async (tx) => {
        let created = 0;
        for (const [index, device] of input.devices.entries()) {
          try {
            await this.insert(tx, context, device);
            created += 1;
          } catch (error) {
            if (error instanceof Error) {
              throw new ConflictException(
                `Fila ${index + 1}: ${error.message}`,
              );
            }
            throw error;
          }
        }
        return { created };
      },
      { timeout: 60_000 },
    );
  }

  async update(context: SecurityContext, id: string, input: UpdateDeviceDto) {
    const current = await this.prisma.device.findFirst({
      where: { id, company_id: context.companyId },
      select: { id: true, status: true, price_usd: true },
    });
    if (!current) throw new NotFoundException('Equipo no encontrado.');
    if (input.warehouseId) {
      await this.assertWarehouse(this.prisma, context, input.warehouseId);
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        const updated = await tx.device.update({
          where: { id },
          data: {
            imei: input.imei,
            serial_number: input.serialNumber,
            model: input.model,
            capacity: input.capacity,
            color: input.color,
            condition: input.condition,
            grade: input.grade,
            battery_health: input.batteryHealth,
            // Users who cannot see costs never overwrite them.
            cost_usd: canSeeCosts(context) ? input.costUsd : undefined,
            price_usd: input.priceUsd,
            wholesale_price_usd: input.wholesalePriceUsd,
            warehouse_id: input.warehouseId,
            supplier: input.supplier,
            warranty_days: input.warrantyDays,
            notes: input.notes,
            hidden_from_store: input.hiddenFromStore,
            origin: input.origin,
            updated_at: new Date(),
          },
          select: deviceListSelect,
        });
        const priceChanged =
          input.priceUsd !== undefined &&
          !current.price_usd.equals(input.priceUsd);
        await this.event(
          tx,
          context,
          id,
          'UPDATED',
          priceChanged
            ? `Precio actualizado de USD ${current.price_usd.toFixed(2)} a USD ${Number(input.priceUsd).toFixed(2)}.`
            : 'Datos del equipo actualizados.',
        );
        return updated;
      });
    } catch (error) {
      throw this.translate(error);
    }
  }

  async changeStatus(
    context: SecurityContext,
    id: string,
    input: ChangeDeviceStatusDto,
  ) {
    const current = await this.prisma.device.findFirst({
      where: { id, company_id: context.companyId },
      select: { status: true },
    });
    if (!current) throw new NotFoundException('Equipo no encontrado.');
    if (current.status === 'SOLD') {
      throw new ConflictException(
        'El equipo está vendido: para que vuelva al stock anulá la venta.',
      );
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        const updated = await tx.device.update({
          where: { id },
          data: { status: input.status, updated_at: new Date() },
          select: deviceListSelect,
        });
        await this.event(
          tx,
          context,
          id,
          'STATUS',
          `${STATUS_LABELS[current.status]} → ${STATUS_LABELS[input.status]}${input.note ? `: ${input.note}` : '.'}`,
        );
        return updated;
      });
    } catch (error) {
      throw this.translate(error);
    }
  }

  /** Only units loaded by mistake: never sold and not linked to anything. */
  async remove(context: SecurityContext, id: string) {
    const device = await this.prisma.device.findFirst({
      where: { id, company_id: context.companyId },
      select: {
        status: true,
        origin: true,
        photos: true,
        _count: { select: { sale_item: true, repair_order: true } },
      },
    });
    if (!device) throw new NotFoundException('Equipo no encontrado.');
    if (
      device.status === 'SOLD' ||
      device.origin === 'TRADE_IN' ||
      device._count.sale_item > 0 ||
      device._count.repair_order > 0
    ) {
      throw new ConflictException(
        'El equipo tiene ventas, canjes o reparaciones asociadas: cambiá su estado en lugar de eliminarlo.',
      );
    }
    await this.prisma.device.delete({ where: { id } });
    return { deleted: true, photos: device.photos };
  }

  private async insert(
    tx: TransactionClient,
    context: SecurityContext,
    input: CreateDeviceDto,
  ) {
    if (!input.imei && !input.serialNumber) {
      throw new BadRequestException(
        'Indicá el IMEI o el número de serie del equipo.',
      );
    }
    if (input.warehouseId) {
      await this.assertWarehouse(tx, context, input.warehouseId);
    }
    try {
      const device = await tx.device.create({
        data: {
          company_id: context.companyId,
          warehouse_id: input.warehouseId,
          imei: input.imei,
          serial_number: input.serialNumber,
          model: input.model,
          capacity: input.capacity,
          color: input.color,
          condition: input.condition,
          grade: input.grade,
          battery_health: input.batteryHealth,
          cost_usd: input.costUsd,
          price_usd: input.priceUsd,
          wholesale_price_usd: input.wholesalePriceUsd,
          origin: input.origin ?? 'PURCHASE',
          supplier: input.supplier,
          warranty_days: input.warrantyDays ?? null,
          notes: input.notes,
          hidden_from_store: input.hiddenFromStore ?? false,
          created_by: context.userId,
        },
        select: deviceListSelect,
      });
      await this.event(
        tx,
        context,
        device.id,
        'CREATED',
        `Ingresó al stock${input.supplier ? ` (proveedor: ${input.supplier})` : ''} con costo USD ${Number(input.costUsd).toFixed(2)}.`,
      );
      return device;
    } catch (error) {
      throw this.translate(error);
    }
  }

  private async assertWarehouse(
    client: TransactionClient | PrismaService,
    context: SecurityContext,
    warehouseId: string,
  ) {
    const warehouse = await client.warehouse.findFirst({
      where: { id: warehouseId, company_id: context.companyId },
      select: { id: true },
    });
    if (!warehouse) throw new NotFoundException('Depósito no encontrado.');
  }

  private event(
    tx: TransactionClient,
    context: SecurityContext,
    deviceId: string,
    type: string,
    description: string,
  ) {
    return tx.device_event.create({
      data: {
        company_id: context.companyId,
        device_id: deviceId,
        event_type: type,
        description,
        created_by: context.userId,
      },
    });
  }

  private translate(error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      return new ConflictException('Ya hay un equipo en stock con ese IMEI.');
    }
    return error;
  }
}
