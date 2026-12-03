import { Injectable, Logger } from '@nestjs/common';

const MP_API = 'https://api.mercadopago.com';
const TIMEOUT_MS = 10_000;

export class MercadoPagoError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'MercadoPagoError';
  }
}

export interface MercadoPagoAccount {
  id: string;
  nickname: string | null;
  siteId: string | null;
}

export interface MercadoPagoPreferenceInput {
  externalReference: string;
  items: Array<{
    id: string;
    title: string;
    quantity: number;
    unitPrice: number;
  }>;
  shippingCost: number;
  payer: { name: string; email?: string; phone?: string };
  backUrl: string;
  notificationUrl?: string;
  statementDescriptor?: string;
  maxInstallments: number;
  expiresInHours?: number;
}

export interface MercadoPagoPayment {
  id: string;
  status: string;
  statusDetail: string | null;
  externalReference: string | null;
  transactionAmount: number;
  currency: string | null;
  dateApproved: string | null;
  paymentMethod: string | null;
}

/**
 * Thin REST client over the seller's own Mercado Pago account (Checkout
 * Pro). Every call takes the seller's access token explicitly — PAMPA never
 * collects money into its own account.
 */
@Injectable()
export class MercadoPagoClient {
  private readonly logger = new Logger(MercadoPagoClient.name);

  async getAccount(accessToken: string): Promise<MercadoPagoAccount> {
    const body = await this.request<Record<string, unknown>>(
      accessToken,
      'GET',
      '/users/me',
    );
    return {
      id: String(body.id),
      nickname: typeof body.nickname === 'string' ? body.nickname : null,
      siteId: typeof body.site_id === 'string' ? body.site_id : null,
    };
  }

  async createPreference(
    accessToken: string,
    input: MercadoPagoPreferenceInput,
  ): Promise<{ id: string; initPoint: string }> {
    const expires = new Date(
      Date.now() + (input.expiresInHours ?? 72) * 3600 * 1000,
    );
    const [firstName, ...rest] = input.payer.name.trim().split(/\s+/);
    const body = await this.request<Record<string, unknown>>(
      accessToken,
      'POST',
      '/checkout/preferences',
      {
        external_reference: input.externalReference,
        items: input.items.map((item) => ({
          id: item.id,
          title: item.title.slice(0, 250),
          quantity: item.quantity,
          unit_price: item.unitPrice,
          currency_id: 'ARS',
        })),
        shipments:
          input.shippingCost > 0
            ? { cost: input.shippingCost, mode: 'not_specified' }
            : undefined,
        payer: {
          name: firstName,
          surname: rest.join(' ') || undefined,
          email: input.payer.email,
        },
        back_urls: {
          success: input.backUrl,
          pending: input.backUrl,
          failure: input.backUrl,
        },
        auto_return: 'approved',
        notification_url: input.notificationUrl,
        statement_descriptor: input.statementDescriptor?.slice(0, 22),
        payment_methods: { installments: input.maxInstallments },
        expires: true,
        expiration_date_to: expires.toISOString(),
      },
    );
    // TEST- credentials pay in Mercado Pago's sandbox checkout.
    const sandbox =
      accessToken.startsWith('TEST-') &&
      typeof body.sandbox_init_point === 'string'
        ? body.sandbox_init_point
        : null;
    const initPoint =
      sandbox ?? (typeof body.init_point === 'string' ? body.init_point : null);
    if (!initPoint || typeof body.id !== 'string') {
      throw new MercadoPagoError(
        'Mercado Pago no devolvió un link de pago.',
        502,
      );
    }
    return { id: body.id, initPoint };
  }

  async getPayment(
    accessToken: string,
    paymentId: string,
  ): Promise<MercadoPagoPayment> {
    const body = await this.request<Record<string, unknown>>(
      accessToken,
      'GET',
      `/v1/payments/${encodeURIComponent(paymentId)}`,
    );
    return this.toPayment(body);
  }

  /** Most relevant payment for an order: an approved one if any, else the newest. */
  async findPaymentByReference(
    accessToken: string,
    externalReference: string,
  ): Promise<MercadoPagoPayment | null> {
    const query = new URLSearchParams({
      external_reference: externalReference,
      sort: 'date_created',
      criteria: 'desc',
      limit: '20',
    });
    const body = await this.request<{
      results?: Array<Record<string, unknown>>;
    }>(accessToken, 'GET', `/v1/payments/search?${query.toString()}`);
    const payments = (body.results ?? []).map((row) => this.toPayment(row));
    return (
      payments.find((payment) => payment.status === 'approved') ??
      payments[0] ??
      null
    );
  }

  private toPayment(body: Record<string, unknown>): MercadoPagoPayment {
    return {
      id: String(body.id),
      status: typeof body.status === 'string' ? body.status : 'unknown',
      statusDetail:
        typeof body.status_detail === 'string' ? body.status_detail : null,
      externalReference:
        typeof body.external_reference === 'string'
          ? body.external_reference
          : null,
      transactionAmount: Number(body.transaction_amount ?? 0),
      currency: typeof body.currency_id === 'string' ? body.currency_id : null,
      dateApproved:
        typeof body.date_approved === 'string' ? body.date_approved : null,
      paymentMethod:
        typeof body.payment_method_id === 'string'
          ? body.payment_method_id
          : null,
    };
  }

  private async request<T>(
    accessToken: string,
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
  ): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${MP_API}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new MercadoPagoError(
        'No pudimos comunicarnos con Mercado Pago. Probá de nuevo.',
        503,
      );
    }
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      this.logger.warn(
        `Mercado Pago ${method} ${path.split('?')[0]} -> ${response.status}: ${text.slice(0, 300)}`,
      );
      throw new MercadoPagoError(
        response.status === 401 || response.status === 403
          ? 'Las credenciales de Mercado Pago no son válidas.'
          : 'Mercado Pago rechazó la operación.',
        response.status,
      );
    }
    return (await response.json()) as T;
  }
}

/** Mercado Pago payment status -> catalog_order.payment_status. */
export function mapMercadoPagoStatus(status: string) {
  switch (status) {
    case 'approved':
      return 'APPROVED';
    case 'authorized':
    case 'in_process':
    case 'in_mediation':
    case 'pending':
      return 'IN_PROCESS';
    case 'rejected':
      return 'REJECTED';
    case 'cancelled':
      return 'CANCELLED';
    case 'refunded':
    case 'charged_back':
      return 'REFUNDED';
    default:
      return 'PENDING';
  }
}
