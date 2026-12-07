import { apiFetch } from '@/services/api';

interface ApiEnvelope<T> {
  data: T;
}

export type CatalogOrderStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export interface CatalogOrderSummary {
  id: string;
  order_number: string;
  status: CatalogOrderStatus;
  customer_name: string;
  customer_phone: string;
  total: string;
  created_at: string;
  accepted_at: string | null;
  rejected_at: string | null;
  sale_id: string | null;
  payment_method: string;
  payment_status: string;
  delivery_method: string;
  fulfillment_status: string;
  _count: { catalog_order_item: number };
}

export type FulfillmentStatus = 'PENDING' | 'READY' | 'SHIPPED' | 'DELIVERED';

export interface CatalogOrderDetail {
  id: string;
  order_number: string;
  status: CatalogOrderStatus;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  notes: string | null;
  subtotal: string;
  total: string;
  created_at: string;
  accepted_at: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  customer_document: string | null;
  public_token: string | null;
  discount_amount: string;
  shipping_cost: string;
  delivery_method: 'PICKUP' | 'LOCAL_DELIVERY' | 'SHIPPING';
  shipping_label: string | null;
  shipping_address: {
    street: string;
    number: string;
    floor?: string;
    city: string;
    province: string;
    postalCode: string;
    notes?: string;
  } | null;
  payment_method: 'MERCADOPAGO' | 'TRANSFER' | 'CASH' | 'TO_AGREE';
  payment_status: string;
  mp_payment_id: string | null;
  paid_at: string | null;
  fulfillment_status: FulfillmentStatus;
  shipping_carrier: string | null;
  shipping_service: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  label_url: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  client_id: string | null;
  sale_id: string | null;
  /** Plan canje quote from the online store. */
  trade_in: {
    mode: 'EXCHANGE' | 'SELL';
    model: string;
    capacity: string;
    color: string | null;
    conditionLabel: string;
    batteryLabel: string;
    unlocked: boolean;
    works: boolean;
    accessories: string[];
    valueUsd: number;
    valueArs: string;
    rate: string;
    validUntil: string;
  } | null;
  catalog: { id: string; display_name: string; slug: string };
  client: { id: string; code: string; first_name: string | null; last_name: string | null } | null;
  sale: {
    id: string;
    sale_number: string;
    status: string;
    total: string;
    confirmed_at: string | null;
  } | null;
  catalog_order_item: Array<{
    id: string;
    product_id: string;
    product_name: string;
    product_code: string;
    variant_label: string | null;
    quantity: string;
    unit_price: string;
    subtotal: string;
    product: { id: string; image_url: string | null; is_active: boolean };
  }>;
}

export const catalogOrdersService = {
  async list(status?: string) {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    return (
      await apiFetch<ApiEnvelope<CatalogOrderSummary[]>>(
        `/catalog-orders${query}`,
      )
    ).data;
  },
  async get(id: string) {
    return (
      await apiFetch<ApiEnvelope<CatalogOrderDetail>>(`/catalog-orders/${id}`)
    ).data;
  },
  async accept(id: string) {
    return (
      await apiFetch<ApiEnvelope<CatalogOrderDetail>>(
        `/catalog-orders/${id}/accept`,
        { method: 'POST' },
      )
    ).data;
  },
  async reject(id: string, reason: string) {
    return (
      await apiFetch<ApiEnvelope<CatalogOrderDetail>>(
        `/catalog-orders/${id}/reject`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason }),
        },
      )
    ).data;
  },
  async setPaymentStatus(id: string, status: 'PENDING' | 'APPROVED' | 'REFUNDED') {
    return (
      await apiFetch<ApiEnvelope<CatalogOrderDetail>>(`/catalog-orders/${id}/payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
    ).data;
  },
  async syncPayment(id: string) {
    return (
      await apiFetch<ApiEnvelope<CatalogOrderDetail>>(`/catalog-orders/${id}/payment/sync`, {
        method: 'POST',
      })
    ).data;
  },
  async updateFulfillment(
    id: string,
    input: { status: FulfillmentStatus; carrier?: string; trackingNumber?: string; trackingUrl?: string },
  ) {
    return (
      await apiFetch<ApiEnvelope<CatalogOrderDetail>>(`/catalog-orders/${id}/fulfillment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
    ).data;
  },
  async createShippingLabel(id: string) {
    return (
      await apiFetch<ApiEnvelope<CatalogOrderDetail>>(`/catalog-orders/${id}/shipping-label`, {
        method: 'POST',
      })
    ).data;
  },
};
