import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const PAYMENT_LABEL: Record<string, string> = {
  MERCADOPAGO: 'Mercado Pago',
  TRANSFER: 'Transferencia bancaria',
  CASH: 'Efectivo',
  TO_AGREE: 'A coordinar',
};

export interface OrderEmailData {
  storeName: string;
  storeSlug: string;
  sellerEmail: string | null;
  orderId: string;
  orderNumber: string;
  publicToken: string;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string;
  total: string;
  paymentMethod: string;
  deliveryLabel: string | null;
  items: Array<{ name: string; quantity: string }>;
}

export type BuyerOrderEvent =
  | 'ACCEPTED'
  | 'REJECTED'
  | 'PAID'
  | 'READY'
  | 'SHIPPED'
  | 'DELIVERED';

export interface BuyerUpdateData {
  event: BuyerOrderEvent;
  storeName: string;
  storeSlug: string;
  orderNumber: string;
  publicToken: string | null;
  customerName: string;
  customerEmail: string | null;
  replyTo?: string | null;
  reason?: string | null;
  pickupAddress?: string | null;
  carrier?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
}

/**
 * Transactional emails for public-catalog orders (Resend, same transport as
 * password reset). Best-effort: a failed email is logged and never breaks a
 * purchase or a payment confirmation.
 */
@Injectable()
export class CatalogOrderNotifier {
  private readonly logger = new Logger(CatalogOrderNotifier.name);

  constructor(private readonly config: ConfigService) {}

  orderCreated(data: OrderEmailData) {
    const frontend = this.frontend();
    const orderUrl = `${frontend}/c/${data.storeSlug}/pedido/${data.publicToken}`;
    const list = this.itemsHtml(data);
    const tasks: Array<Promise<void>> = [];
    if (data.customerEmail) {
      tasks.push(
        this.send({
          to: data.customerEmail,
          replyTo: data.sellerEmail ?? undefined,
          subject: `Tu pedido ${data.orderNumber} en ${data.storeName}`,
          html: `<p>Hola ${this.escape(data.customerName)},</p><p>Recibimos tu pedido <strong>${this.escape(data.orderNumber)}</strong> en ${this.escape(data.storeName)}.</p>${list}<p>Total: <strong>$${this.escape(data.total)}</strong> · Pago: ${this.escape(PAYMENT_LABEL[data.paymentMethod] ?? data.paymentMethod)}${data.deliveryLabel ? ` · Entrega: ${this.escape(data.deliveryLabel)}` : ''}</p><p><a href="${this.escape(orderUrl)}">Ver el estado de tu pedido</a></p>`,
        }),
      );
    }
    if (data.sellerEmail) {
      tasks.push(
        this.send({
          to: data.sellerEmail,
          subject: `Nuevo pedido ${data.orderNumber} · $${data.total}`,
          html: `<p>Entró un pedido nuevo en tu catálogo <strong>${this.escape(data.storeName)}</strong>.</p><p>Cliente: ${this.escape(data.customerName)} · ${this.escape(data.customerPhone)}</p>${list}<p>Total: <strong>$${this.escape(data.total)}</strong> · Pago: ${this.escape(PAYMENT_LABEL[data.paymentMethod] ?? data.paymentMethod)}${data.deliveryLabel ? ` · Entrega: ${this.escape(data.deliveryLabel)}` : ''}</p><p><a href="${this.escape(`${frontend}/dashboard/catalog-orders/${data.orderId}`)}">Ver pedido en PAMPA</a></p>`,
        }),
      );
    }
    void Promise.all(tasks);
  }

  paymentApproved(data: OrderEmailData) {
    if (data.sellerEmail) {
      void this.send({
        to: data.sellerEmail,
        subject: `Pago acreditado · ${data.orderNumber} · $${data.total}`,
        html: `<p>Mercado Pago acreditó el pago del pedido <strong>${this.escape(data.orderNumber)}</strong> de ${this.escape(data.customerName)}.</p><p><a href="${this.escape(`${this.frontend()}/dashboard/catalog-orders/${data.orderId}`)}">Preparar el pedido</a></p>`,
      });
    }
    this.buyerUpdate({
      event: 'PAID',
      storeName: data.storeName,
      storeSlug: data.storeSlug,
      orderNumber: data.orderNumber,
      publicToken: data.publicToken,
      customerName: data.customerName,
      customerEmail: data.customerEmail,
      replyTo: data.sellerEmail,
    });
  }

  /** Tells the buyer their order moved forward (accepted, paid, shipped...). */
  buyerUpdate(data: BuyerUpdateData) {
    if (!data.customerEmail || !data.publicToken) return;
    const orderUrl = `${this.frontend()}/c/${data.storeSlug}/pedido/${data.publicToken}`;
    const store = this.escape(data.storeName);
    const number = this.escape(data.orderNumber);
    let subject: string;
    let body: string;
    switch (data.event) {
      case 'ACCEPTED':
        subject = `${data.storeName} confirmó tu pedido ${data.orderNumber}`;
        body = `<p><strong>${store}</strong> confirmó tu pedido <strong>${number}</strong> y lo está preparando.</p>`;
        break;
      case 'REJECTED':
        subject = `Tu pedido ${data.orderNumber} fue cancelado`;
        body = `<p><strong>${store}</strong> no pudo tomar tu pedido <strong>${number}</strong>.</p>${data.reason ? `<p>Motivo: ${this.escape(data.reason)}</p>` : ''}`;
        break;
      case 'PAID':
        subject = `Pago confirmado · pedido ${data.orderNumber}`;
        body = `<p>Recibimos el pago de tu pedido <strong>${number}</strong> en ${store}. ¡Gracias!</p>`;
        break;
      case 'READY':
        subject = `Tu pedido ${data.orderNumber} está listo para retirar`;
        body = `<p>Tu pedido <strong>${number}</strong> ya está listo para retirar en ${store}.</p>${data.pickupAddress ? `<p>Dirección: ${this.escape(data.pickupAddress)}</p>` : ''}`;
        break;
      case 'SHIPPED':
        subject = `Tu pedido ${data.orderNumber} está en camino`;
        body = `<p>${store} despachó tu pedido <strong>${number}</strong>.</p>${
          data.trackingNumber
            ? `<p>Seguimiento${data.carrier ? ` (${this.escape(data.carrier)})` : ''}: ${
                data.trackingUrl
                  ? `<a href="${this.escape(data.trackingUrl)}">${this.escape(data.trackingNumber)}</a>`
                  : `<strong>${this.escape(data.trackingNumber)}</strong>`
              }</p>`
            : ''
        }`;
        break;
      case 'DELIVERED':
        subject = `Pedido ${data.orderNumber} entregado`;
        body = `<p>Tu pedido <strong>${number}</strong> de ${store} figura como entregado. ¡Que lo disfrutes!</p>`;
        break;
    }
    void this.send({
      to: data.customerEmail,
      replyTo: data.replyTo ?? undefined,
      subject,
      html: `<p>Hola ${this.escape(data.customerName)},</p>${body}<p><a href="${this.escape(orderUrl)}">Ver el estado de tu pedido</a></p>`,
    });
  }

  private async send(input: {
    to: string;
    subject: string;
    html: string;
    replyTo?: string;
  }) {
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    const from =
      this.config.get<string>('ORDERS_EMAIL_FROM') ??
      this.config.get<string>('PASSWORD_RESET_FROM');
    if (!apiKey || !from) return;
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [input.to],
          reply_to:
            input.replyTo ||
            this.config.get<string>('EMAIL_REPLY_TO') ||
            undefined,
          subject: input.subject,
          html: input.html,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        this.logger.warn(`Order email failed: ${response.status}`);
      }
    } catch (error) {
      this.logger.warn(`Order email failed: ${(error as Error).message}`);
    }
  }

  private itemsHtml(data: OrderEmailData) {
    return `<ul>${data.items
      .map(
        (item) =>
          `<li>${this.escape(item.quantity)} × ${this.escape(item.name)}</li>`,
      )
      .join('')}</ul>`;
  }

  private frontend() {
    return (this.config.get<string>('FRONTEND_URL') ?? '').replace(/\/$/, '');
  }

  private escape(value: string) {
    return value.replace(
      /[&<>"']/g,
      (character) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#039;',
        })[character]!,
    );
  }
}
