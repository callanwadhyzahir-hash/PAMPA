import { randomBytes } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../../database/prisma.service';
import {
  AR_PROVINCES,
  normalizePostalCode,
  parsePaymentSettings,
  parseShippingSettings,
  type PaymentMethod,
  type PaymentSettings,
  type ShippingSettings,
} from './checkout-settings';
import { CatalogOrderNotifier } from './catalog-order-notifier.service';
import { CheckoutSecretCipher } from './checkout-secret-cipher';
import { EnviaClient } from './envia.client';
import {
  mapMercadoPagoStatus,
  MercadoPagoClient,
  MercadoPagoError,
  type MercadoPagoPayment,
} from './mercadopago.client';
import {
  computeShippingOptions,
  paymentDiscount,
  type CarrierQuote,
  type ShippingOption,
} from './shipping-calculator';

/** The subset of `catalog` the checkout needs (see CatalogRepository.findBySlugPublic). */
export interface CheckoutCatalog {
  id: string;
  company_id: string;
  slug: string;
  display_name: string;
  whatsapp: string | null;
  contact_email?: string | null;
  payment_settings: Prisma.JsonValue;
  shipping_settings: Prisma.JsonValue;
  min_order_amount: Prisma.Decimal | null;
  mp_access_token_enc: string | null;
  mp_connected_at: Date | null;
  envia_api_key_enc: string | null;
}

export interface CheckoutAddressInput {
  street: string;
  number: string;
  floor?: string;
  city: string;
  province: string;
  postalCode: string;
  notes?: string;
}

export interface CheckoutInput {
  delivery?: { optionId: string; address?: CheckoutAddressInput };
  paymentMethod?: PaymentMethod;
}

export interface PreparedCheckout {
  optionId: string;
  address: CheckoutAddressInput | null;
  postalCode: string | null;
  province: string | null;
  carrierQuotes: CarrierQuote[];
  paymentMethod: PaymentMethod;
}

export interface ResolvedCheckout {
  option: ShippingOption;
  shippingCost: Prisma.Decimal;
  discount: Prisma.Decimal;
  paymentMethod: PaymentMethod;
  address: CheckoutAddressInput | null;
}

const PUBLIC_ORDER_SELECT = {
  id: true,
  order_number: true,
  status: true,
  created_at: true,
  customer_name: true,
  customer_email: true,
  customer_phone: true,
  subtotal: true,
  discount_amount: true,
  shipping_cost: true,
  total: true,
  delivery_method: true,
  shipping_label: true,
  shipping_address: true,
  payment_method: true,
  payment_status: true,
  paid_at: true,
  fulfillment_status: true,
  shipping_carrier: true,
  tracking_number: true,
  tracking_url: true,
  shipped_at: true,
  delivered_at: true,
  public_token: true,
  trade_in: true,
  catalog_order_item: {
    orderBy: { line_number: 'asc' as const },
    select: {
      product_id: true,
      product_name: true,
      variant_label: true,
      quantity: true,
      unit_price: true,
      subtotal: true,
    },
  },
} satisfies Prisma.catalog_orderSelect;

type PublicOrderRow = Prisma.catalog_orderGetPayload<{
  select: typeof PUBLIC_ORDER_SELECT;
}>;

@Injectable()
export class StorefrontCheckoutService {
  private readonly logger = new Logger(StorefrontCheckoutService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: CheckoutSecretCipher,
    private readonly mercadoPago: MercadoPagoClient,
    private readonly envia: EnviaClient,
    private readonly config: ConfigService,
    @Optional() private readonly notifier?: CatalogOrderNotifier,
  ) {}

  createPublicToken() {
    return randomBytes(24).toString('base64url');
  }

  /** What the storefront needs to render checkout — no secrets, no bank data. */
  publicConfig(catalog: CheckoutCatalog) {
    const payments = parsePaymentSettings(catalog.payment_settings);
    const shipping = parseShippingSettings(catalog.shipping_settings);
    return {
      paymentMethods: this.availablePaymentMethods(catalog, payments).map(
        (method) => ({
          method,
          discountPercent:
            method === 'TRANSFER'
              ? payments.transfer.discountPercent
              : method === 'CASH'
                ? payments.cash.discountPercent
                : 0,
          maxInstallments:
            method === 'MERCADOPAGO'
              ? payments.mercadopago.maxInstallments
              : null,
        }),
      ),
      delivery: {
        pickup: shipping.pickup.enabled
          ? {
              address: shipping.pickup.address,
              instructions: shipping.pickup.instructions,
            }
          : null,
        localDelivery: shipping.local.enabled
          ? { area: shipping.local.area, price: shipping.local.price }
          : null,
        nationwide:
          shipping.national.enabled || this.enviaActive(catalog, shipping),
        freeShippingFrom: shipping.freeShippingFrom,
      },
      minOrderAmount: catalog.min_order_amount
        ? Number(catalog.min_order_amount)
        : null,
    };
  }

  async quote(
    catalog: CheckoutCatalog,
    input: { postalCode?: string; province?: string; city?: string },
    productsSubtotal: number,
    units: number,
  ) {
    const shipping = parseShippingSettings(catalog.shipping_settings);
    const postalCode = normalizePostalCode(input.postalCode);
    const province = this.province(input.province);
    const quotes =
      postalCode && province
        ? await this.carrierQuotes(catalog, shipping, {
            postalCode,
            province,
            city: input.city,
            units,
            declaredValue: productsSubtotal,
          })
        : [];
    return computeShippingOptions(
      shipping,
      { postalCode, province },
      productsSubtotal,
      quotes,
    );
  }

  /** Network part of checkout resolution — runs BEFORE the order transaction. */
  async prepare(
    catalog: CheckoutCatalog,
    input: CheckoutInput,
    units: number,
  ): Promise<PreparedCheckout> {
    const shipping = parseShippingSettings(catalog.shipping_settings);
    const payments = parsePaymentSettings(catalog.payment_settings);
    const available = this.availablePaymentMethods(catalog, payments);
    const paymentMethod =
      input.paymentMethod ??
      (available.includes('TO_AGREE') ? 'TO_AGREE' : available[0]);
    if (!paymentMethod || !available.includes(paymentMethod)) {
      throw new BadRequestException(
        'El medio de pago elegido no está disponible. Elegí otro.',
      );
    }

    const optionId =
      input.delivery?.optionId ?? (shipping.pickup.enabled ? 'pickup' : '');
    if (!optionId) {
      throw new BadRequestException('Elegí cómo querés recibir tu pedido.');
    }
    const address = input.delivery?.address
      ? this.cleanAddress(input.delivery.address)
      : null;
    if (optionId !== 'pickup' && !address) {
      throw new BadRequestException(
        'Completá la dirección de entrega para calcular el envío.',
      );
    }
    const postalCode = address ? normalizePostalCode(address.postalCode) : null;
    const province = address ? this.province(address.province) : null;
    if (address && (!postalCode || !province)) {
      throw new BadRequestException(
        'Revisá el código postal y la provincia de la dirección de entrega.',
      );
    }
    const carrierQuotes =
      optionId.startsWith('envia:') && postalCode && province
        ? await this.carrierQuotes(catalog, shipping, {
            postalCode,
            province,
            city: address?.city,
            units,
            declaredValue: 0,
          })
        : [];
    return {
      optionId,
      address,
      postalCode,
      province,
      carrierQuotes,
      paymentMethod,
    };
  }

  /** Pure part — recomputes prices server-side with the real subtotal. */
  resolve(
    catalog: CheckoutCatalog,
    prepared: PreparedCheckout,
    productsSubtotal: Prisma.Decimal,
  ): ResolvedCheckout {
    const subtotal = productsSubtotal.toNumber();
    if (
      catalog.min_order_amount &&
      productsSubtotal.lessThan(catalog.min_order_amount)
    ) {
      throw new BadRequestException(
        `La compra mínima es de $${Number(catalog.min_order_amount).toLocaleString('es-AR')}.`,
      );
    }
    const options = computeShippingOptions(
      parseShippingSettings(catalog.shipping_settings),
      { postalCode: prepared.postalCode, province: prepared.province },
      subtotal,
      prepared.carrierQuotes,
    );
    const option = options.find(
      (candidate) => candidate.id === prepared.optionId,
    );
    if (!option) {
      throw new ConflictException({
        message:
          'La opción de envío elegida ya no está disponible para esa dirección. Volvé a calcular el envío.',
        details: { code: 'SHIPPING_UNAVAILABLE' },
      });
    }
    const payments = parsePaymentSettings(catalog.payment_settings);
    const percent =
      prepared.paymentMethod === 'TRANSFER'
        ? payments.transfer.discountPercent
        : prepared.paymentMethod === 'CASH'
          ? payments.cash.discountPercent
          : 0;
    return {
      option,
      shippingCost: new Prisma.Decimal(option.price),
      discount: new Prisma.Decimal(paymentDiscount(subtotal, percent)),
      paymentMethod: prepared.paymentMethod,
      address: option.method === 'PICKUP' ? null : prepared.address,
    };
  }

  /** Creates the Mercado Pago Checkout Pro link for an order. Null if MP is not usable. */
  async createPaymentLink(catalog: CheckoutCatalog, orderId: string) {
    const token = this.mpToken(catalog);
    if (!token) return null;
    const order = await this.prisma.catalog_order.findFirst({
      where: { id: orderId, catalog_id: catalog.id },
      select: PUBLIC_ORDER_SELECT,
    });
    if (!order || !order.public_token) return null;
    if (order.payment_status === 'APPROVED') return null;
    const payments = parsePaymentSettings(catalog.payment_settings);
    const productsTotal = order.subtotal.minus(order.discount_amount);
    const frontend = (this.config.get<string>('FRONTEND_URL') ?? '').replace(
      /\/$/,
      '',
    );
    const apiPublic = (this.config.get<string>('API_PUBLIC_URL') ?? '').replace(
      /\/$/,
      '',
    );
    const preference = await this.mercadoPago.createPreference(token, {
      externalReference: order.id,
      // One consolidated line keeps the MP total == order total exactly, even
      // with discounts (MP has no per-preference discount field).
      items: [
        {
          id: order.id,
          title: `Pedido PED-${order.order_number.toString().padStart(8, '0')} · ${catalog.display_name}`,
          quantity: 1,
          unitPrice: Number(productsTotal.toFixed(2)),
        },
      ],
      shippingCost: Number(order.shipping_cost),
      payer: {
        name: order.customer_name,
        email: order.customer_email ?? undefined,
        phone: order.customer_phone,
      },
      backUrl: `${frontend}/c/${catalog.slug}/pedido/${order.public_token}`,
      notificationUrl: apiPublic.startsWith('https://')
        ? `${apiPublic}/storefront/${catalog.slug}/webhooks/mercadopago`
        : undefined,
      statementDescriptor: catalog.display_name,
      maxInstallments: payments.mercadopago.maxInstallments,
    });
    await this.prisma.catalog_order.update({
      where: { id: order.id },
      data: { mp_preference_id: preference.id, updated_at: new Date() },
    });
    return preference.initPoint;
  }

  async getPublicOrder(catalog: CheckoutCatalog, publicToken: string) {
    let order = await this.findByToken(catalog, publicToken);
    if (
      order.payment_method === 'MERCADOPAGO' &&
      order.payment_status !== 'APPROVED' &&
      order.status !== 'REJECTED'
    ) {
      const payment = await this.safeFindPayment(catalog, order.id);
      if (payment && (await this.applyPayment(catalog, order.id, payment))) {
        order = await this.findByToken(catalog, publicToken);
      }
    }
    return this.toPublicOrder(catalog, order);
  }

  async retryPayment(catalog: CheckoutCatalog, publicToken: string) {
    const order = await this.findByToken(catalog, publicToken);
    if (order.payment_method !== 'MERCADOPAGO') {
      throw new BadRequestException('Este pedido no se paga online.');
    }
    if (order.payment_status === 'APPROVED') {
      throw new ConflictException('Este pedido ya está pago.');
    }
    if (order.status === 'REJECTED' || order.status === 'CANCELLED') {
      throw new ConflictException('Este pedido fue cancelado por el comercio.');
    }
    try {
      const url = await this.createPaymentLink(catalog, order.id);
      if (!url)
        throw new BadRequestException(
          'El comercio no tiene cobros online activos.',
        );
      return { paymentUrl: url };
    } catch (error) {
      throw this.asHttp(error);
    }
  }

  /** Mercado Pago webhook / IPN. Never trusts the payload: re-reads the payment from MP. */
  async handleMercadoPagoNotification(
    catalog: CheckoutCatalog,
    paymentId: string,
  ) {
    const token = this.mpToken(catalog);
    if (!token || !/^\d{1,30}$/.test(paymentId)) return { received: true };
    try {
      const payment = await this.mercadoPago.getPayment(token, paymentId);
      if (payment.externalReference) {
        await this.applyPayment(catalog, payment.externalReference, payment);
      }
    } catch (error) {
      this.logger.warn(
        `MP notification ${paymentId} for catalog ${catalog.id} failed: ${(error as Error).message}`,
      );
    }
    return { received: true };
  }

  /** Seller-side "sync with Mercado Pago" for one order. */
  async syncOrderPayment(catalog: CheckoutCatalog, orderId: string) {
    const payment = await this.safeFindPayment(catalog, orderId);
    if (payment) await this.applyPayment(catalog, orderId, payment);
    return payment ? mapMercadoPagoStatus(payment.status) : null;
  }

  async applyPayment(
    catalog: CheckoutCatalog,
    orderId: string,
    payment: MercadoPagoPayment,
  ) {
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) return false;
    const order = await this.prisma.catalog_order.findFirst({
      where: { id: orderId, catalog_id: catalog.id },
      select: {
        id: true,
        total: true,
        payment_status: true,
        mp_payment_id: true,
        order_number: true,
        public_token: true,
        customer_name: true,
        customer_email: true,
        customer_phone: true,
        payment_method: true,
        shipping_label: true,
      },
    });
    if (!order) return false;
    let status = mapMercadoPagoStatus(payment.status);
    if (status === 'APPROVED') {
      const amountOk =
        payment.transactionAmount + 0.5 >= Number(order.total) &&
        (payment.currency === null || payment.currency === 'ARS');
      if (!amountOk) {
        this.logger.warn(
          `MP payment ${payment.id} amount ${payment.transactionAmount} does not cover order ${order.id} total ${order.total.toString()}`,
        );
        status = 'IN_PROCESS';
      }
    }
    // Never move an approved order backwards except through a refund.
    if (order.payment_status === 'APPROVED' && status !== 'REFUNDED')
      return false;
    if (order.payment_status === status && order.mp_payment_id === payment.id)
      return false;
    // Optimistic transition: a webhook and a buyer-page poll can race; only
    // the one that still sees the previous status applies it (and notifies).
    const { count } = await this.prisma.catalog_order.updateMany({
      where: { id: order.id, payment_status: order.payment_status },
      data: {
        payment_status: status,
        mp_payment_id: payment.id,
        paid_at:
          status === 'APPROVED'
            ? payment.dateApproved
              ? new Date(payment.dateApproved)
              : new Date()
            : null,
        updated_at: new Date(),
      },
    });
    if (count === 0) return false;
    if (status === 'APPROVED') {
      this.notifier?.paymentApproved({
        storeName: catalog.display_name,
        storeSlug: catalog.slug,
        sellerEmail: catalog.contact_email ?? null,
        orderId: order.id,
        orderNumber: `PED-${order.order_number.toString().padStart(8, '0')}`,
        publicToken: order.public_token ?? '',
        customerName: order.customer_name,
        customerEmail: order.customer_email,
        customerPhone: order.customer_phone,
        total: order.total.toFixed(2),
        paymentMethod: order.payment_method,
        deliveryLabel: order.shipping_label,
        items: [],
      });
    }
    return true;
  }

  mpToken(catalog: Pick<CheckoutCatalog, 'mp_access_token_enc'>) {
    if (!catalog.mp_access_token_enc || !this.cipher.isConfigured())
      return null;
    try {
      return this.cipher.decrypt(catalog.mp_access_token_enc);
    } catch {
      this.logger.error(
        'Could not decrypt a Mercado Pago token (key rotated?).',
      );
      return null;
    }
  }

  enviaKey(catalog: Pick<CheckoutCatalog, 'envia_api_key_enc'>) {
    if (!catalog.envia_api_key_enc || !this.cipher.isConfigured()) return null;
    try {
      return this.cipher.decrypt(catalog.envia_api_key_enc);
    } catch {
      return null;
    }
  }

  asHttp(error: unknown) {
    if (error instanceof HttpException) return error;
    if (error instanceof MercadoPagoError) {
      return new HttpException(error.message, error.status >= 500 ? 502 : 400);
    }
    return error instanceof Error ? error : new Error(String(error));
  }

  private availablePaymentMethods(
    catalog: CheckoutCatalog,
    payments: PaymentSettings,
  ): PaymentMethod[] {
    const methods: PaymentMethod[] = [];
    if (
      payments.mercadopago.enabled &&
      catalog.mp_access_token_enc &&
      this.cipher.isConfigured()
    ) {
      methods.push('MERCADOPAGO');
    }
    if (
      payments.transfer.enabled &&
      (payments.transfer.alias || payments.transfer.cbu)
    ) {
      methods.push('TRANSFER');
    }
    if (payments.cash.enabled) methods.push('CASH');
    if (payments.toAgree.enabled || methods.length === 0)
      methods.push('TO_AGREE');
    return methods;
  }

  private enviaActive(catalog: CheckoutCatalog, shipping: ShippingSettings) {
    return Boolean(
      shipping.envia.enabled &&
      catalog.envia_api_key_enc &&
      shipping.envia.origin.postalCode &&
      shipping.envia.origin.province,
    );
  }

  private async carrierQuotes(
    catalog: CheckoutCatalog,
    shipping: ShippingSettings,
    destination: {
      postalCode: string;
      province: string;
      city?: string;
      units: number;
      declaredValue: number;
    },
  ) {
    if (!this.enviaActive(catalog, shipping)) return [];
    const key = this.enviaKey(catalog);
    if (!key) return [];
    try {
      return await this.envia.quote(
        key,
        shipping.envia,
        destination,
        Math.max(1, destination.units),
        destination.declaredValue,
      );
    } catch (error) {
      this.logger.warn(`Envia quote failed: ${(error as Error).message}`);
      return [];
    }
  }

  private async safeFindPayment(catalog: CheckoutCatalog, orderId: string) {
    const token = this.mpToken(catalog);
    if (!token) return null;
    try {
      return await this.mercadoPago.findPaymentByReference(token, orderId);
    } catch {
      return null;
    }
  }

  private async findByToken(catalog: CheckoutCatalog, publicToken: string) {
    if (!/^[A-Za-z0-9_-]{20,64}$/.test(publicToken)) {
      throw new NotFoundException('Pedido no encontrado.');
    }
    const order = await this.prisma.catalog_order.findFirst({
      where: { public_token: publicToken, catalog_id: catalog.id },
      select: PUBLIC_ORDER_SELECT,
    });
    if (!order) throw new NotFoundException('Pedido no encontrado.');
    return order;
  }

  private toPublicOrder(catalog: CheckoutCatalog, order: PublicOrderRow) {
    const payments = parsePaymentSettings(catalog.payment_settings);
    const shipping = parseShippingSettings(catalog.shipping_settings);
    const awaitingTransfer =
      order.payment_method === 'TRANSFER' &&
      order.payment_status !== 'APPROVED';
    return {
      orderNumber: `PED-${order.order_number.toString().padStart(8, '0')}`,
      publicToken: order.public_token,
      status: order.status,
      createdAt: order.created_at,
      customerName: order.customer_name,
      items: order.catalog_order_item.map((item) => ({
        productId: item.product_id,
        productName: item.product_name,
        variantLabel: item.variant_label,
        quantity: item.quantity,
        unitPrice: item.unit_price,
        subtotal: item.subtotal,
      })),
      tradeIn: order.trade_in,
      subtotal: order.subtotal,
      discount: order.discount_amount,
      shippingCost: order.shipping_cost,
      total: order.total,
      delivery: {
        method: order.delivery_method,
        label: order.shipping_label,
        address: order.shipping_address,
        pickup:
          order.delivery_method === 'PICKUP'
            ? {
                address: shipping.pickup.address,
                instructions: shipping.pickup.instructions,
              }
            : null,
      },
      payment: {
        method: order.payment_method,
        status: order.payment_status,
        paidAt: order.paid_at,
        canPayOnline:
          order.payment_method === 'MERCADOPAGO' &&
          order.payment_status !== 'APPROVED' &&
          order.status !== 'REJECTED' &&
          order.status !== 'CANCELLED',
        transfer: awaitingTransfer
          ? {
              alias: payments.transfer.alias,
              cbu: payments.transfer.cbu,
              holder: payments.transfer.holder,
              bank: payments.transfer.bank,
            }
          : null,
      },
      fulfillment: {
        status: order.fulfillment_status,
        carrier: order.shipping_carrier,
        trackingNumber: order.tracking_number,
        trackingUrl: order.tracking_url,
        shippedAt: order.shipped_at,
        deliveredAt: order.delivered_at,
      },
    };
  }

  private province(value?: string | null) {
    const code = value?.trim().toUpperCase();
    return code && code in AR_PROVINCES ? code : null;
  }

  private cleanAddress(address: CheckoutAddressInput): CheckoutAddressInput {
    const clean = (value?: string) =>
      value?.trim().replace(/\s+/g, ' ') || undefined;
    return {
      street: clean(address.street) ?? '',
      number: clean(address.number) ?? '',
      floor: clean(address.floor),
      city: clean(address.city) ?? '',
      province: address.province.trim().toUpperCase(),
      postalCode:
        normalizePostalCode(address.postalCode) ?? address.postalCode.trim(),
      notes: clean(address.notes),
    };
  }
}
