import { apiFetch } from '@/services/api';
import type { RepairPartRequest } from '@/services/apple/apple.service';

interface ApiEnvelope<T> {
  data: T;
}

type SupplierRef = { id: string; name: string; phone: string | null };
type Person = { id: string; first_name: string; last_name: string } | null;

export type PurchaseOrderStatus = 'OPEN' | 'PARTIAL' | 'RECEIVED' | 'CANCELLED';

export interface ReorderSuggestions {
  low_stock: Array<{
    product: { id: string; code: string; name: string; unit: string };
    quantity: string;
    minimum: string;
    on_order: string;
    suggested: string;
    supplier: SupplierRef | null;
  }>;
  part_requests: Array<{
    id: string;
    description: string;
    quantity: string;
    created_at: string;
    product: { id: string; code: string; name: string } | null;
    repair_order: {
      id: string;
      order_number: string;
      device_brand: string | null;
      device_model: string;
      status: string;
      priority: string;
    };
    supplier: SupplierRef | null;
  }>;
}

export interface PurchaseOrderSummary {
  id: string;
  code: string;
  status: PurchaseOrderStatus;
  notes: string | null;
  created_at: string;
  sent_at: string | null;
  closed_at: string | null;
  supplier: SupplierRef;
  warehouse: { id: string; name: string };
  creator: Person;
  item_count: number;
  fully_received_count: number;
}

export interface PurchaseOrderItem {
  id: string;
  product_id: string | null;
  variant_id: string | null;
  description: string;
  quantity: string;
  received_quantity: string;
  /** cost is absent for users without costs.read. */
  product: { code: string; barcode: string | null; unit: string; cost?: string } | null;
  product_variant: { label: string } | null;
  repair_part_request: Array<{
    id: string;
    status: string;
    repair_order: { id: string; order_number: string; customer_name: string };
  }>;
}

export interface PurchaseOrder extends Omit<PurchaseOrderSummary, 'item_count' | 'fully_received_count'> {
  items: PurchaseOrderItem[];
  receipts: Array<{ id: string; code: string; status: string; created_at: string }>;
}

export interface PurchaseOrderInput {
  supplierId: string;
  warehouseId: string;
  notes?: string | null;
  items: Array<{
    productId?: string | null;
    description?: string | null;
    quantity: number;
    partRequestIds?: string[];
  }>;
}

function json(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
}

export const purchaseOrdersService = {
  async suggestions() {
    return (await apiFetch<ApiEnvelope<ReorderSuggestions>>('/purchase-orders/suggestions')).data;
  },
  async list(status?: string) {
    const suffix = status ? `?status=${encodeURIComponent(status)}` : '';
    return (await apiFetch<ApiEnvelope<PurchaseOrderSummary[]>>(`/purchase-orders${suffix}`)).data;
  },
  async get(id: string) {
    return (await apiFetch<ApiEnvelope<PurchaseOrder>>(`/purchase-orders/${id}`)).data;
  },
  async create(input: PurchaseOrderInput) {
    return (await apiFetch<ApiEnvelope<PurchaseOrder>>('/purchase-orders', json('POST', input))).data;
  },
  async markSent(id: string) {
    return (await apiFetch<ApiEnvelope<PurchaseOrder>>(`/purchase-orders/${id}/sent`, json('POST'))).data;
  },
  async receive(
    id: string,
    input: {
      documentNumber?: string | null;
      notes?: string | null;
      items: Array<{ itemId: string; quantity: number; unitCost?: number | null }>;
    },
  ) {
    return (
      await apiFetch<
        ApiEnvelope<{ order: PurchaseOrder; receipt: { id: string; code: string } | null }>
      >(`/purchase-orders/${id}/receive`, json('POST', input))
    ).data;
  },
  async cancel(id: string) {
    return (await apiFetch<ApiEnvelope<PurchaseOrder>>(`/purchase-orders/${id}/cancel`, json('POST'))).data;
  },
  async requestPart(repairId: string, input: { productId?: string | null; description?: string | null; quantity?: number }) {
    return (
      await apiFetch<ApiEnvelope<RepairPartRequest>>(`/apple/repairs/${repairId}/part-requests`, json('POST', input))
    ).data;
  },
  async cancelPartRequest(repairId: string, requestId: string) {
    return apiFetch<ApiEnvelope<{ id: string; status: 'CANCELLED' }>>(
      `/apple/repairs/${repairId}/part-requests/${requestId}`,
      { method: 'DELETE' },
    );
  },
};

/** WhatsApp text for a supplier order, ready to send. */
export function supplierOrderMessage(order: PurchaseOrder, shopName: string): string {
  const lines = order.items.map((item) => {
    const quantity = Number(item.quantity);
    const variant = item.product_variant ? ` (${item.product_variant.label})` : '';
    const code = item.product?.code ? ` [${item.product.code}]` : '';
    return `• ${quantity} × ${item.description}${variant}${code}`;
  });
  return [
    `Hola ${order.supplier.name}! Te paso un pedido de ${shopName} (${order.code}):`,
    '',
    ...lines,
    ...(order.notes ? ['', order.notes] : []),
    '',
    '¿Me confirmás disponibilidad y precio? Gracias!',
  ].join('\n');
}

export function whatsappLink(phone: string | null | undefined, text: string): string | null {
  const digits = phone?.replace(/\D/g, '');
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export const PURCHASE_ORDER_STATUS_LABELS: Record<PurchaseOrderStatus, string> = {
  OPEN: 'Pedido',
  PARTIAL: 'Llegó una parte',
  RECEIVED: 'Recibido',
  CANCELLED: 'Cancelado',
};

export const PURCHASE_ORDER_STATUS_VARIANT: Record<PurchaseOrderStatus, 'info' | 'warning' | 'success' | 'danger'> = {
  OPEN: 'info',
  PARTIAL: 'warning',
  RECEIVED: 'success',
  CANCELLED: 'danger',
};
