import { HttpException, Injectable, Logger } from '@nestjs/common';

import { StorefrontService } from '../storefront/storefront.service';
import { AgentsRepository } from './agents.repository';

const MAX_LINES = 20;
const PAYMENT_METHODS = [
  'MERCADOPAGO',
  'TRANSFER',
  'CASH',
  'TO_AGREE',
] as const;
type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface AgentOrderLine {
  productId: string;
  variantId?: string;
  quantity: number;
}

export interface AgentOrderInput {
  customerName: string;
  phone?: string;
  lines: AgentOrderLine[];
  delivery: 'PICKUP' | 'DELIVERY';
  address?: string;
  deliveryWhen?: string;
  paymentMethod?: PaymentMethod;
  notes?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Lets a STORE agent turn a chat into a real store order: it goes through the
 * exact same StorefrontService.submitOrder() as the web checkout (same prices,
 * stock checks, rate limit and seller notification), so it shows up in
 * "Pedidos del catálogo" as PENDING for the team to confirm. Home delivery is
 * left "a coordinar": the address and time go into the order notes and the
 * conversation is flagged for a person.
 */
@Injectable()
export class AgentOrderService {
  private readonly logger = new Logger(AgentOrderService.name);

  constructor(
    private readonly repository: AgentsRepository,
    private readonly storefront: StorefrontService,
  ) {}

  async create(
    context: {
      agentId: string;
      conversationId: string;
      ownerCompanyId: string;
    },
    args: Record<string, unknown>,
  ): Promise<unknown> {
    const slug = await this.repository.findEnabledCatalogSlug(
      context.ownerCompanyId,
    );
    if (!slug) return { error: 'STORE_DISABLED' };
    const input = parseOrderArgs(args);
    if ('error' in input) return input;

    const conversation = await this.repository.findConversation(
      context.agentId,
      context.conversationId,
    );
    const phone =
      input.phone ??
      (conversation?.channel === 'WHATSAPP' ? conversation.contact_key : '');
    if (!phone || phone.replace(/\D/g, '').length < 6) {
      return {
        error: 'MISSING_PHONE',
        hint: 'Pedile un teléfono de contacto.',
      };
    }

    const notes = [
      'Pedido armado por el asistente de WhatsApp.',
      input.delivery === 'DELIVERY'
        ? `ENTREGA A DOMICILIO A COORDINAR. Dirección: ${input.address}.${
            input.deliveryWhen ? ` Cuándo: ${input.deliveryWhen}.` : ''
          }`
        : input.deliveryWhen
          ? `Retira en el local: ${input.deliveryWhen}.`
          : null,
      input.notes ? `Nota del cliente: ${input.notes}` : null,
    ]
      .filter(Boolean)
      .join(' ')
      .slice(0, 500);

    try {
      const order = await this.storefront.submitOrder(
        slug,
        {
          customerName: input.customerName,
          customerPhone: phone.slice(0, 50),
          notes,
          // The store's own pickup option; a home delivery is coordinated by a person.
          delivery: { optionId: 'pickup' },
          paymentMethod: input.paymentMethod,
          items: input.lines,
        },
        `agent:${context.conversationId}`,
      );
      await this.repository.upsertLead(
        context.agentId,
        context.conversationId,
        {
          name: input.customerName,
          phone,
          interest: `Pedido ${order.orderNumber}`,
        },
      );
      // A person confirms stock, payment and (if any) the delivery.
      await this.repository.markNeedsHuman(context.conversationId);
      return {
        created: true,
        orderNumber: order.orderNumber,
        total: `ARS ${order.total.toFixed(2)}`,
        paymentMethod: order.paymentMethod,
        paymentUrl: order.paymentUrl ?? null,
        items: order.items.map((item) => ({
          name: item.variantLabel
            ? `${item.productName} (${item.variantLabel})`
            : item.productName,
          quantity: item.quantity.toString(),
          subtotal: `ARS ${item.subtotal.toFixed(2)}`,
        })),
        delivery:
          input.delivery === 'DELIVERY' ? 'A_COORDINAR' : 'RETIRO_EN_LOCAL',
      };
    } catch (reason) {
      if (reason instanceof HttpException) {
        const body = reason.getResponse();
        const raw =
          typeof body === 'string'
            ? body
            : (body as { message?: unknown }).message;
        const message =
          typeof raw === 'string'
            ? raw
            : Array.isArray(raw)
              ? raw.filter((part) => typeof part === 'string').join(' ')
              : reason.message;
        return { error: 'ORDER_REJECTED', message };
      }
      this.logger.error(`Agent order failed: ${String(reason)}`);
      return { error: 'ORDER_FAILED' };
    }
  }
}

/** Validates the model's arguments; returns a short error the model can act on. */
export function parseOrderArgs(
  args: Record<string, unknown>,
): AgentOrderInput | { error: string; hint?: string } {
  const text = (value: unknown, max: number) =>
    typeof value === 'string' && value.trim()
      ? value.trim().slice(0, max)
      : undefined;
  const customerName = text(args.customerName, 150);
  if (!customerName || customerName.length < 2) {
    return { error: 'MISSING_NAME', hint: 'Pedile nombre y apellido.' };
  }
  const rawLines = Array.isArray(args.items) ? args.items : [];
  const merged = new Map<string, AgentOrderLine>();
  for (const raw of rawLines.slice(0, MAX_LINES)) {
    if (!raw || typeof raw !== 'object') continue;
    const line = raw as Record<string, unknown>;
    const productId = typeof line.productId === 'string' ? line.productId : '';
    const variantId =
      typeof line.variantId === 'string' && UUID.test(line.variantId)
        ? line.variantId
        : undefined;
    const quantity = Math.floor(Number(line.quantity ?? 1));
    if (!UUID.test(productId) || !(quantity >= 1 && quantity <= 99)) {
      return {
        error: 'INVALID_ITEM',
        hint: 'Usá el productId (y variantId si tiene variantes) que devuelve search_catalog.',
      };
    }
    const key = `${productId}:${variantId ?? ''}`;
    const current = merged.get(key);
    merged.set(key, {
      productId,
      variantId,
      quantity: (current?.quantity ?? 0) + quantity,
    });
  }
  if (merged.size === 0) {
    return { error: 'EMPTY_ORDER', hint: 'Agregá al menos un producto.' };
  }
  const delivery = args.delivery === 'DELIVERY' ? 'DELIVERY' : 'PICKUP';
  const address = text(args.address, 250);
  if (delivery === 'DELIVERY' && !address) {
    return {
      error: 'MISSING_ADDRESS',
      hint: 'Pedile calle, número, barrio o localidad para la entrega.',
    };
  }
  const paymentMethod = PAYMENT_METHODS.find(
    (method) => method === args.paymentMethod,
  );
  const phone = text(args.phone, 50);
  return {
    customerName,
    phone,
    lines: [...merged.values()],
    delivery,
    address,
    deliveryWhen: text(args.deliveryWhen, 120),
    paymentMethod,
    notes: text(args.notes, 200),
  };
}
