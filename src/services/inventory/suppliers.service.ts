import { apiFetch } from '@/services/api';

interface ApiEnvelope<T> {
  data: T;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SupplierInput {
  name?: string;
  phone?: string | null;
  notes?: string | null;
  isActive?: boolean;
}

export const suppliersService = {
  async list(params?: { search?: string; includeInactive?: boolean }) {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.includeInactive) query.set('includeInactive', 'true');
    const suffix = query.size ? `?${query.toString()}` : '';
    return (await apiFetch<ApiEnvelope<Supplier[]>>(`/suppliers${suffix}`)).data;
  },
  async create(input: SupplierInput & { name: string }) {
    return (
      await apiFetch<ApiEnvelope<Supplier>>('/suppliers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
    ).data;
  },
  async update(id: string, input: SupplierInput) {
    return (
      await apiFetch<ApiEnvelope<Supplier>>(`/suppliers/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
    ).data;
  },
};
