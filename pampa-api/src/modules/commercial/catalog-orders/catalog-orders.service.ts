import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';

import { StorefrontDevicesService } from '../../storefront/devices/storefront-devices.service';
import { ClientRepository } from '../clients/repositories/client.repository';
import { SalesService } from '../sales/sales.service';
import { StockRepository } from '../../inventory/stock/repositories/stock.repository';
import type { SecurityContext } from '../../auth/types/security-context';
import { CatalogRepository } from '../../catalog/storefront/repositories/catalog.repository';
import { parseShippingSettings } from '../../storefront/checkout/checkout-settings';
import {
  CatalogOrderNotifier,
  type BuyerOrderEvent,
} from '../../storefront/checkout/catalog-order-notifier.service';
import {
  EnviaClient,
  EnviaError,
} from '../../storefront/checkout/envia.client';
import { StorefrontCheckoutService } from '../../storefront/checkout/storefront-checkout.service';
import { RejectOrderDto } from './dto/reject-order.dto';
import {
  UpdateFulfillmentDto,
  UpdatePaymentStatusDto,
} from './dto/update-fulfillment.dto';
import { CatalogOrderRepository } from './repositories/catalog-order.repository';

const PAYMENT_METHOD_NOTE: Record<string, string> = {
  MERCADOPAGO: 'Mercado Pago',
  TRANSFER: 'transferencia',
  CASH: 'efectivo',
  TO_AGREE: 'a coordinar',
};

const PAYMENT_STATUS_NOTE: Record<string, string> = {
  PENDING: 'pendiente',
  IN_PROCESS: 'en proceso',
  APPROVED: 'pagado',
  REJECTED: 'rechazado',
  CANCELLED: 'cancelado',
  REFUNDED: 'devuelto',
};

@Injectable()
export class CatalogOrdersService {
  constructor(
    private readonly repository: CatalogOrderRepository,
    private readonly clientRepository: ClientRepository,
    private readonly salesService: SalesService,
    private readonly stockRepository: StockRepository,
    private readonly catalogs: CatalogRepository,
    private readonly checkout: StorefrontCheckoutService,
    private readonly envia: EnviaClient,
    private readonly storefrontDevices: StorefrontDevicesService,
    @Optional() private readonly notifier?: CatalogOrderNotifier,
  ) {}

  findAll(context: SecurityContext, status?: string) {
    return this.repository.findAll(context.companyId, status);
  }

  async findOne(context: SecurityContext, id: string) {
    const order = await this.repository.findById(context.companyId, id);
    if (!order) throw new NotFoundException('Pedido no encontrado.');
    return order;
  }

  async accept(context: SecurityContext, id: string) {
    const accepted = await this.stockRepository.transaction(async (tx) => {
      // Claim the PENDING->ACCEPTED transition first, atomically, before
      // creating anything. This is what makes double-accept (two admins
      // clicking at once, a retried request) impossible: only the
      // transaction that wins this UPDATE goes on to create a client/sale.
      const claimed = await this.repository.claimForAccept(
        tx,
        context.companyId,
        id,
      );
      if (!claimed) {
        const exists = await this.repository.findByIdTx(
          tx,
          context.companyId,
          id,
        );
        if (!exists) throw new NotFoundException('Pedido no encontrado.');
        throw new ConflictException('El pedido ya fue procesado.');
      }

      const order = await this.repository.findByIdTx(tx, context.companyId, id);
      if (!order) throw new NotFoundException('Pedido no encontrado.');

      const [firstName, ...rest] = order.customer_name.trim().split(/\s+/);
      const lastName = rest.join(' ');
      const existingClient = await this.clientRepository.findByPhoneOrEmailTx(
        tx,
        context.companyId,
        order.customer_phone,
        order.customer_email ?? undefined,
      );
      const client =
        existingClient ??
        (await this.clientRepository.createTx(tx, context.companyId, {
          code: `WEB-${order.order_number.toString()}`,
          first_name: firstName || order.customer_name,
          last_name: lastName || undefined,
          phone: order.customer_phone,
          email: order.customer_email ?? undefined,
          notes: 'Cliente creado automáticamente desde un pedido del catálogo.',
        }));

      // "Solo vender mi iPhone": nothing to sell, the purchase of the used
      // unit is registered when the seller inspects it.
      if (order.catalog_order_item.length === 0) {
        await this.repository.linkAcceptedSale(tx, id, {
          clientId: client.id,
          saleId: null,
        });
        return this.repository.findByIdTx(tx, context.companyId, id);
      }

      const sale = await this.salesService.createTx(tx, context, {
        branchId: order.catalog.branch_id,
        warehouseId: order.catalog.warehouse_id,
        clientId: client.id,
        notes: this.saleNotes(order),
        items: order.catalog_order_item.map((item) =>
          item.device_id
            ? {
                // IMEI unit reserved by the web order: sold at the ARS price
                // the buyer saw (rate of the order day), not today's rate.
                productId: item.product_id,
                deviceId: item.device_id,
                quantity: 1,
                unitPriceOverride: item.unit_price,
              }
            : {
                productId: item.product_id,
                variantId: item.variant_id ?? undefined,
                quantity: item.quantity.toNumber(),
              },
        ),
      });

      await this.repository.linkAcceptedSale(tx, id, {
        clientId: client.id,
        saleId: sale.id,
      });

      return this.repository.findByIdTx(tx, context.companyId, id);
    });
    if (accepted) await this.notifyBuyer(context, accepted, 'ACCEPTED');
    return accepted;
  }

  async reject(context: SecurityContext, id: string, input: RejectOrderDto) {
    const rejected = await this.stockRepository.transaction(async (tx) => {
      const claimed = await this.repository.claimForReject(
        tx,
        context.companyId,
        id,
        this.required(input.reason),
      );
      if (!claimed) {
        const exists = await this.repository.findByIdTx(
          tx,
          context.companyId,
          id,
        );
        if (!exists) throw new NotFoundException('Pedido no encontrado.');
        throw new ConflictException('El pedido ya fue procesado.');
      }
      const order = await this.repository.findByIdTx(tx, context.companyId, id);
      if (order) {
        await this.storefrontDevices.release(
          tx,
          context.companyId,
          id,
          `Liberado: se rechazó el pedido web PED-${order.order_number.toString().padStart(8, '0')}`,
        );
      }
      return order;
    });
    if (rejected) await this.notifyBuyer(context, rejected, 'REJECTED');
    return rejected;
  }

  async setPaymentStatus(
    context: SecurityContext,
    id: string,
    input: UpdatePaymentStatusDto,
  ) {
    const before = await this.findOne(context, id);
    await this.repository.updateOrder(context.companyId, id, {
      payment_status: input.status,
      paid_at: input.status === 'APPROVED' ? new Date() : null,
    });
    const after = await this.findOne(context, id);
    if (input.status === 'APPROVED' && before.payment_status !== 'APPROVED') {
      await this.notifyBuyer(context, after, 'PAID');
    }
    return after;
  }

  async syncPayment(context: SecurityContext, id: string) {
    const order = await this.findOne(context, id);
    if (order.payment_method !== 'MERCADOPAGO') {
      throw new BadRequestException(
        'Este pedido no se cobra con Mercado Pago.',
      );
    }
    const catalog = await this.requireCheckoutCatalog(context);
    await this.checkout.syncOrderPayment(catalog, id);
    return this.findOne(context, id);
  }

  async updateFulfillment(
    context: SecurityContext,
    id: string,
    input: UpdateFulfillmentDto,
  ) {
    const order = await this.findOne(context, id);
    if (order.status === 'REJECTED') {
      throw new ConflictException('El pedido fue rechazado.');
    }
    const now = new Date();
    await this.repository.updateOrder(context.companyId, id, {
      fulfillment_status: input.status,
      shipping_carrier: input.carrier?.trim() || order.shipping_carrier,
      tracking_number: input.trackingNumber?.trim() || order.tracking_number,
      tracking_url: input.trackingUrl?.trim() || order.tracking_url,
      shipped_at:
        input.status === 'SHIPPED' || input.status === 'DELIVERED'
          ? (order.shipped_at ?? now)
          : null,
      delivered_at: input.status === 'DELIVERED' ? now : null,
    });
    const updated = await this.findOne(context, id);
    if (input.status !== order.fulfillment_status) {
      if (input.status === 'SHIPPED' || input.status === 'DELIVERED') {
        await this.notifyBuyer(context, updated, input.status);
      } else if (
        input.status === 'READY' &&
        updated.delivery_method === 'PICKUP'
      ) {
        await this.notifyBuyer(context, updated, 'READY');
      }
    }
    return updated;
  }

  /** Buys the shipping label on the seller's Envia account for the carrier the buyer chose. */
  async createShippingLabel(context: SecurityContext, id: string) {
    const order = await this.findOne(context, id);
    if (
      order.delivery_method !== 'SHIPPING' ||
      !order.shipping_carrier ||
      !order.shipping_service
    ) {
      throw new BadRequestException(
        'Solo se generan etiquetas para envíos cotizados con Andreani, OCA o Correo Argentino.',
      );
    }
    if (order.label_url) {
      throw new ConflictException('Este pedido ya tiene etiqueta.');
    }
    const address = (order.shipping_address ?? {}) as Record<
      string,
      string | undefined
    >;
    if (
      !address.street ||
      !address.postalCode ||
      !address.province ||
      !address.city
    ) {
      throw new BadRequestException(
        'El pedido no tiene una dirección de entrega completa.',
      );
    }
    const catalog = await this.requireCheckoutCatalog(context);
    const key = this.checkout.enviaKey(catalog);
    if (!key) {
      throw new BadRequestException(
        'Conectá tu cuenta de Envia en la configuración de envíos.',
      );
    }
    const shipping = parseShippingSettings(catalog.shipping_settings);
    const units = order.catalog_order_item.reduce(
      (sum, item) => sum + item.quantity.toNumber(),
      0,
    );
    try {
      const label = await this.envia.generateLabel(
        key,
        shipping.envia,
        order.shipping_carrier,
        order.shipping_service,
        {
          name: order.customer_name,
          phone: order.customer_phone,
          email: order.customer_email ?? undefined,
          street: address.street,
          number: address.number ?? 'S/N',
          city: address.city,
          province: address.province,
          postalCode: address.postalCode,
        },
        Math.max(1, Math.ceil(units)),
        order.subtotal.toNumber(),
      );
      await this.repository.updateOrder(context.companyId, id, {
        tracking_number: label.trackingNumber,
        tracking_url: label.trackingUrl,
        label_url: label.labelUrl,
        fulfillment_status: 'READY',
      });
    } catch (error) {
      if (error instanceof EnviaError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
    return this.findOne(context, id);
  }

  /** Best-effort buyer email; never blocks the seller's action. */
  private async notifyBuyer(
    context: SecurityContext,
    order: Awaited<ReturnType<CatalogOrdersService['findOne']>>,
    event: BuyerOrderEvent,
  ) {
    if (!this.notifier || !order.customer_email) return;
    try {
      const catalog = await this.catalogs.findCheckout(context.companyId);
      const shipping = catalog
        ? parseShippingSettings(catalog.shipping_settings)
        : null;
      this.notifier.buyerUpdate({
        event,
        storeName: order.catalog.display_name,
        storeSlug: order.catalog.slug,
        orderNumber: `PED-${order.order_number.toString().padStart(8, '0')}`,
        publicToken: order.public_token,
        customerName: order.customer_name,
        customerEmail: order.customer_email,
        replyTo: catalog?.contact_email ?? null,
        reason: order.rejection_reason,
        pickupAddress: shipping?.pickup.address ?? null,
        carrier: order.shipping_carrier,
        trackingNumber: order.tracking_number,
        trackingUrl: order.tracking_url,
      });
    } catch {
      // Emails are best-effort.
    }
  }

  private async requireCheckoutCatalog(context: SecurityContext) {
    const catalog = await this.catalogs.findCheckout(context.companyId);
    if (!catalog) throw new NotFoundException('Catálogo no configurado.');
    return catalog;
  }

  private saleNotes(order: {
    order_number: bigint;
    delivery_method: string;
    shipping_label?: string | null;
    shipping_cost?: { toString(): string } | null;
    discount_amount?: { toString(): string } | null;
    payment_method?: string | null;
    payment_status?: string | null;
    trade_in?: unknown;
  }) {
    const parts = [
      `Generada desde pedido de catálogo PED-${order.order_number.toString().padStart(8, '0')}.`,
    ];
    if (order.shipping_label) {
      parts.push(
        `Entrega: ${order.shipping_label} ($${order.shipping_cost?.toString() ?? '0'}).`,
      );
    }
    if (order.discount_amount && Number(order.discount_amount.toString()) > 0) {
      parts.push(
        `Descuento por medio de pago: $${order.discount_amount.toString()}.`,
      );
    }
    const tradeIn = order.trade_in as {
      model?: string;
      capacity?: string;
      conditionLabel?: string;
      batteryLabel?: string;
      valueArs?: string;
      valueUsd?: number;
    } | null;
    if (tradeIn?.model) {
      parts.push(
        `Plan canje cotizado online: ${tradeIn.model} ${tradeIn.capacity ?? ''}, ${tradeIn.conditionLabel ?? ''}, batería ${tradeIn.batteryLabel ?? ''} → $${tradeIn.valueArs ?? '?'} (USD ${tradeIn.valueUsd ?? '?'}). Validar el equipo y registrarlo como pago "Plan canje".`,
      );
    }
    if (order.payment_method) {
      parts.push(
        `Pago: ${PAYMENT_METHOD_NOTE[order.payment_method] ?? order.payment_method} (${PAYMENT_STATUS_NOTE[order.payment_status ?? 'PENDING'] ?? order.payment_status}).`,
      );
    }
    return parts.join(' ');
  }

  private required(value: string) {
    return value.trim().replace(/\s+/g, ' ');
  }
}
