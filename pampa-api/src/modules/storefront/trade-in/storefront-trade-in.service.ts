import { createHash } from 'node:crypto';

import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../../database/prisma.service';
import { currentUsdRate, money } from '../../apple/shared/exchange-rate';
import type { SecurityContext } from '../../auth/types/security-context';
import { RateLimitService } from '../../auth/rate-limit/rate-limit.service';
import { CatalogRepository } from '../../catalog/storefront/repositories/catalog.repository';
import { CatalogOrderNotifier } from '../checkout/catalog-order-notifier.service';
import { StorefrontCheckoutService } from '../checkout/storefront-checkout.service';
import { StorefrontDevicesService } from '../devices/storefront-devices.service';
import { StorefrontRepository } from '../repositories/storefront.repository';
import {
  ACCESSORY_INFO,
  BATTERY_INFO,
  CONDITION_INFO,
  computeTradeInValue,
  parseTradeInSettings,
  publicTradeInModels,
  type TradeInAnswers,
} from './trade-in-settings';
import { TradeInRequestDto, UpdateTradeInSettingsDto } from './trade-in.dto';

const REQUEST_LIMIT = 5;
const REQUEST_WINDOW_MS = 10 * 60 * 1000;
const QUOTE_LIMIT = 60;
const QUOTE_WINDOW_MS = 10 * 60 * 1000;

type PublicCatalog = NonNullable<
  Awaited<ReturnType<CatalogRepository['findBySlugPublic']>>
>;

/** Stored on catalog_order.trade_in: everything the seller needs to validate. */
export interface StoredTradeIn {
  mode: 'EXCHANGE' | 'SELL';
  model: string;
  capacity: string;
  color: string | null;
  condition: string;
  conditionLabel: string;
  battery: string;
  batteryLabel: string;
  unlocked: boolean;
  works: boolean;
  accessories: string[];
  valueUsd: number;
  valueArs: string;
  rate: string;
  quotedAt: string;
  validUntil: string;
}

/**
 * "Plan canje" in the online store: the buyer describes their iPhone, gets
 * an instant quote (always recomputed here, never trusted from the client)
 * and can use it as part of payment for a listed device, or just sell it.
 * The quote is subject to inspection, so these orders are always "pickup /
 * validation in store" + "payment to agree".
 */
@Injectable()
export class StorefrontTradeInService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogs: CatalogRepository,
    private readonly repository: StorefrontRepository,
    private readonly devices: StorefrontDevicesService,
    private readonly checkout: StorefrontCheckoutService,
    private readonly rateLimit: RateLimitService,
    @Optional() private readonly notifier?: CatalogOrderNotifier,
  ) {}

  // ---------------------------------------------------------------- public

  async publicConfig(slug: string) {
    const catalog = await this.requireCatalog(slug);
    const settings = parseTradeInSettings(catalog.trade_in_settings);
    const enabled = settings.enabled && Object.keys(settings.prices).length > 0;
    return {
      enabled,
      validityHours: settings.validityHours,
      notes: settings.notes || null,
      models: enabled ? publicTradeInModels(settings) : [],
      conditions: Object.entries(CONDITION_INFO).map(([value, info]) => ({
        value,
        ...info,
      })),
      battery: Object.entries(BATTERY_INFO).map(([value, label]) => ({
        value,
        label,
      })),
      accessories: Object.entries(ACCESSORY_INFO).map(([value, label]) => ({
        value,
        label,
      })),
      acceptsFaulty: settings.faultPercent > 0,
    };
  }

  async quote(slug: string, answers: TradeInAnswers, clientIp: string) {
    const catalog = await this.requireCatalog(slug);
    await this.rateLimit.consume({
      action: 'catalog_trade_in_quote',
      key: `${slug}:${clientIp}`,
      limit: QUOTE_LIMIT,
      windowMs: QUOTE_WINDOW_MS,
    });
    const result = await this.evaluate(catalog, answers);
    if (!result.accepted)
      return { accepted: false as const, reason: result.reason };
    return {
      accepted: true as const,
      valueUsd: result.stored.valueUsd,
      valueArs: result.stored.valueArs,
      validUntil: result.stored.validUntil,
    };
  }

  /**
   * Quote for the store's chat assistant: same computation as the public
   * quote, without the per-IP limit (the agent's own limits apply). Also
   * returns the quote link so the buyer can lock it in the store.
   */
  async quoteForAgent(slug: string, answers: TradeInAnswers) {
    const catalog = await this.requireCatalog(slug);
    const result = await this.evaluate(catalog, answers);
    if (!result.accepted)
      return { accepted: false as const, reason: result.reason };
    return {
      accepted: true as const,
      valueUsd: result.stored.valueUsd,
      valueArs: result.stored.valueArs,
      validUntil: result.stored.validUntil,
    };
  }

  async submit(slug: string, input: TradeInRequestDto, clientIp: string) {
    const catalog = await this.requireCatalog(slug);
    await this.rateLimit.consume({
      action: 'catalog_order_submit',
      key: `${slug}:${clientIp}`,
      limit: REQUEST_LIMIT,
      windowMs: REQUEST_WINDOW_MS,
    });
    const evaluated = await this.evaluate(catalog, input.answers);
    if (!evaluated.accepted) throw new BadRequestException(evaluated.reason);
    const tradeIn: StoredTradeIn = {
      ...evaluated.stored,
      mode: input.listingId ? 'EXCHANGE' : 'SELL',
    };
    const tradeInArs = new Prisma.Decimal(tradeIn.valueArs);

    const created = await this.prisma.$transaction(async (tx) => {
      const reserved = input.listingId
        ? await this.devices.reserve(tx, catalog, [
            { listingId: input.listingId, quantity: 1 },
          ])
        : [];
      const items = reserved.map((device, index) => ({
        productId: device.productId,
        deviceId: device.deviceId,
        lineNumber: index + 1,
        productName: device.productName,
        productCode: device.productCode,
        quantity: new Prisma.Decimal(1),
        unitPrice: device.unitPrice,
        subtotal: device.unitPrice,
      }));
      const subtotal = items.reduce(
        (sum, item) => sum.plus(item.subtotal),
        new Prisma.Decimal(0),
      );
      // Selling only (or trade-in worth more than the device): nothing to pay.
      const total = Prisma.Decimal.max(subtotal.minus(tradeInArs), 0);

      const order = await this.repository.createOrder(tx, {
        companyId: catalog.company_id,
        catalogId: catalog.id,
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone.trim(),
        customerEmail:
          input.customerEmail?.trim().toLocaleLowerCase() || undefined,
        notes: input.notes?.trim() || undefined,
        requesterIpHash: createHash('sha256').update(clientIp).digest('hex'),
        subtotal,
        total,
        checkout: {
          public_token: this.checkout.createPublicToken(),
          customer_document: input.customerDocument,
          delivery_method: 'PICKUP',
          shipping_label: 'Validación del canje y entrega en el local',
          shipping_cost: new Prisma.Decimal(0),
          discount_amount: new Prisma.Decimal(0),
          payment_method: 'TO_AGREE',
        },
        tradeIn: tradeIn as unknown as Prisma.InputJsonValue,
        items,
      });
      const orderNumber = `PED-${order.order_number.toString().padStart(8, '0')}`;
      await this.devices.logReservation(
        tx,
        catalog.company_id,
        reserved.map((device) => device.deviceId),
        orderNumber,
      );
      return {
        id: order.id,
        orderNumber,
        publicToken: order.public_token ?? '',
        total: order.total,
        itemNames: order.catalog_order_item.map((item) => item.product_name),
      };
    });

    this.notifier?.orderCreated({
      storeName: catalog.display_name,
      storeSlug: catalog.slug,
      sellerEmail: catalog.contact_email,
      orderId: created.id,
      orderNumber: created.orderNumber,
      publicToken: created.publicToken,
      customerName: input.customerName.trim(),
      customerEmail: input.customerEmail?.trim() || null,
      customerPhone: input.customerPhone.trim(),
      total: created.total.toFixed(2),
      paymentMethod: 'TO_AGREE',
      deliveryLabel: 'Validación del canje en el local',
      items: [
        ...created.itemNames.map((name) => ({ name, quantity: '1' })),
        {
          name: `Entrega en canje: ${tradeIn.model} ${tradeIn.capacity} (cotizado $${Number(tradeIn.valueArs).toLocaleString('es-AR')})`,
          quantity: '1',
        },
      ],
    });
    return {
      orderNumber: created.orderNumber,
      publicToken: created.publicToken,
      total: created.total,
      tradeIn,
    };
  }

  // ---------------------------------------------------------------- seller

  async getSettings(context: SecurityContext) {
    const catalog = await this.prisma.catalog.findUnique({
      where: { company_id: context.companyId },
      select: { trade_in_settings: true },
    });
    if (!catalog)
      throw new NotFoundException('Configurá primero tu catálogo público.');
    return parseTradeInSettings(catalog.trade_in_settings);
  }

  async updateSettings(
    context: SecurityContext,
    input: UpdateTradeInSettingsDto,
  ) {
    const settings = parseTradeInSettings(input as unknown as Prisma.JsonValue);
    const updated = await this.prisma.catalog.updateMany({
      where: { company_id: context.companyId },
      data: {
        trade_in_settings: settings as unknown as Prisma.InputJsonValue,
        updated_at: new Date(),
      },
    });
    if (!updated.count)
      throw new NotFoundException('Configurá primero tu catálogo público.');
    return settings;
  }

  // --------------------------------------------------------------- helpers

  private async evaluate(catalog: PublicCatalog, answers: TradeInAnswers) {
    const settings = parseTradeInSettings(catalog.trade_in_settings);
    if (!settings.enabled) {
      return {
        accepted: false as const,
        reason: 'Esta tienda no tiene plan canje online.',
      };
    }
    const result = computeTradeInValue(settings, answers);
    if (!result.accepted) return result;
    const rate = await currentUsdRate(this.prisma, catalog.company_id);
    if (!rate) {
      return {
        accepted: false as const,
        reason: 'No podemos cotizar en este momento. Escribinos.',
      };
    }
    const now = new Date();
    const stored: Omit<StoredTradeIn, 'mode'> = {
      model: answers.model,
      capacity: answers.capacity,
      color: answers.color?.trim() || null,
      condition: answers.condition,
      conditionLabel: CONDITION_INFO[answers.condition].label,
      battery: answers.battery,
      batteryLabel: BATTERY_INFO[answers.battery],
      unlocked: answers.unlocked,
      works: answers.works,
      accessories: [...new Set(answers.accessories)].map(
        (key) => ACCESSORY_INFO[key],
      ),
      valueUsd: result.valueUsd,
      valueArs: money(rate.mul(result.valueUsd)).toFixed(2),
      rate: rate.toFixed(2),
      quotedAt: now.toISOString(),
      validUntil: new Date(
        now.getTime() + settings.validityHours * 3_600_000,
      ).toISOString(),
    };
    return { accepted: true as const, stored };
  }

  private async requireCatalog(slug: string) {
    const catalog = await this.catalogs.findBySlugPublic(slug);
    if (!catalog) throw new NotFoundException('Catálogo no disponible.');
    return catalog;
  }
}
