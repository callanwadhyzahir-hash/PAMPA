import { apiFetch } from '@/services/api';

interface ApiEnvelope<T> {
  data: T;
}

type Person = { id: string; first_name: string; last_name: string } | null;

export interface StockReceiptSummary {
  id: string;
  code: string;
  status: 'ACTIVE' | 'VOIDED';
  document_number: string | null;
  /** Absent for users without costs.read (the API strips it). */
  total_cost?: string;
  has_attachment: boolean;
  item_count: number;
  created_at: string;
  voided_at: string | null;
  supplier: { id: string; name: string } | null;
  warehouse: { id: string; code: string; name: string };
  creator: Person;
}

export interface StockReceiptItem {
  id: string;
  product_id: string;
  variant_id: string | null;
  product_name: string;
  quantity: string;
  /** Absent for users without costs.read. */
  unit_cost?: string | null;
  product: { code: string; barcode: string | null; unit: string };
  product_variant: { label: string } | null;
}

export interface StockReceipt
  extends Omit<StockReceiptSummary, 'item_count' | 'supplier'> {
  notes: string | null;
  void_reason: string | null;
  /** Owner only: the delivery-note photo shows costs. */
  attachment_url?: string | null;
  supplier: { id: string; name: string; phone: string | null } | null;
  voider: Person;
  items: StockReceiptItem[];
}

export interface StockReceiptInput {
  warehouseId: string;
  supplierId?: string | null;
  documentNumber?: string | null;
  notes?: string | null;
  items: {
    productId: string;
    variantId?: string;
    quantity: number;
    unitCost?: number | null;
  }[];
}

export const stockReceiptsService = {
  async list(params?: { search?: string; status?: string }) {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    const suffix = query.size ? `?${query.toString()}` : '';
    return (
      await apiFetch<ApiEnvelope<StockReceiptSummary[]>>(
        `/stock-receipts${suffix}`,
      )
    ).data;
  },
  async get(id: string) {
    return (await apiFetch<ApiEnvelope<StockReceipt>>(`/stock-receipts/${id}`))
      .data;
  },
  async create(input: StockReceiptInput) {
    return (
      await apiFetch<ApiEnvelope<StockReceipt>>('/stock-receipts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
    ).data;
  },
  async void(id: string, reason: string) {
    return (
      await apiFetch<ApiEnvelope<StockReceipt>>(`/stock-receipts/${id}/void`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      })
    ).data;
  },
  async uploadAttachment(id: string, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return (
      await apiFetch<ApiEnvelope<{ id: string; has_attachment: true }>>(
        `/stock-receipts/${id}/attachment`,
        { method: 'POST', body: formData },
      )
    ).data;
  },
};
