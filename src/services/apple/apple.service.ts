import { apiFetch } from '@/services/api';
import type { AppleBusinessProfile, BusinessVertical } from '@/types/auth';

interface ApiEnvelope<T> {
  data: T;
}

export type DeviceCondition = 'NEW_SEALED' | 'NEW_OPEN' | 'USED' | 'REFURBISHED';
export type DeviceGrade = 'A+' | 'A' | 'B' | 'C';
export type DeviceStatus = 'IN_STOCK' | 'RESERVED' | 'SOLD' | 'IN_REPAIR' | 'RETURNED';
export type DeviceOrigin = 'PURCHASE' | 'TRADE_IN' | 'CONSIGNMENT';

export interface Device {
  id: string;
  imei: string | null;
  serial_number: string | null;
  model: string;
  capacity: string | null;
  color: string | null;
  condition: DeviceCondition;
  grade: DeviceGrade | null;
  battery_health: number | null;
  cost_usd: string;
  price_usd: string;
  wholesale_price_usd: string | null;
  status: DeviceStatus;
  origin: DeviceOrigin;
  supplier: string | null;
  warranty_days: number;
  sold_at: string | null;
  sold_price_usd: string | null;
  warranty_until: string | null;
  created_at: string;
  warehouse: { id: string; name: string } | null;
}

export interface DeviceDetail extends Device {
  notes: string | null;
  sold_rate: string | null;
  updated_at: string;
  sale: {
    id: string;
    sale_number: string;
    sale_date: string;
    status: string;
    client: {
      id: string;
      first_name: string | null;
      last_name: string | null;
      business_name: string | null;
      phone: string | null;
    } | null;
  } | null;
  trade_in_payment: { id: string; sale_id: string } | null;
  device_event: Array<{ id: string; event_type: string; description: string; created_at: string }>;
  repair_order: Array<{ id: string; order_number: string; status: RepairStatus; reported_issue: string; created_at: string }>;
}

export interface DeviceInput {
  imei?: string;
  serialNumber?: string;
  model: string;
  capacity?: string;
  color?: string;
  condition: DeviceCondition;
  grade?: DeviceGrade;
  batteryHealth?: number;
  costUsd: number;
  priceUsd: number;
  wholesalePriceUsd?: number;
  warehouseId?: string;
  origin?: 'PURCHASE' | 'CONSIGNMENT';
  supplier?: string;
  warrantyDays?: number;
  notes?: string;
}

export interface DeviceLookup {
  devices: Array<
    Device & {
      sale: {
        id: string;
        sale_number: string;
        client: { first_name: string | null; last_name: string | null; business_name: string | null } | null;
      } | null;
    }
  >;
  repairs: Array<{
    id: string;
    order_number: string;
    status: RepairStatus;
    device_model: string;
    reported_issue: string;
    customer_name: string;
    is_warranty: boolean;
    received_at: string;
    delivered_at: string | null;
    warranty_days: number;
  }>;
}

export interface ExchangeRateEntry {
  id: string;
  rate: string;
  source: string;
  created_at: string;
  user?: { first_name: string; last_name: string };
}

export interface MarketRate {
  source: string;
  name: string;
  buy: number | null;
  sell: number | null;
  updatedAt: string | null;
}

export type RepairStatus =
  | 'RECEIVED'
  | 'DIAGNOSING'
  | 'WAITING_APPROVAL'
  | 'WAITING_PARTS'
  | 'IN_REPAIR'
  | 'READY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface RepairOrder {
  id: string;
  order_number: string;
  status: RepairStatus;
  customer_name: string;
  customer_phone: string | null;
  device_model: string;
  imei: string | null;
  reported_issue: string;
  technician_name: string | null;
  estimate_amount: string | null;
  final_amount: string | null;
  is_warranty: boolean;
  promised_at: string | null;
  received_at: string;
  ready_at: string | null;
  delivered_at: string | null;
  tracking_token: string;
  sale_id: string | null;
}

export interface RepairOrderDetail extends RepairOrder {
  customer_email: string | null;
  device_color: string | null;
  accessories: string | null;
  diagnosis: string | null;
  intake_checklist: Record<string, boolean | string> | null;
  warranty_days: number;
  created_at: string;
  branch: { id: string; name: string } | null;
  warehouse: { id: string; name: string } | null;
  client: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    business_name: string | null;
    phone: string | null;
  } | null;
  device: { id: string; model: string; imei: string | null; status: DeviceStatus } | null;
  sale: { id: string; sale_number: string; status: string; total: string } | null;
  repair_order_event: Array<{
    id: string;
    status: RepairStatus | null;
    note: string | null;
    visible_to_customer: boolean;
    created_at: string;
  }>;
  repair_order_part: Array<{
    id: string;
    product_id: string;
    product_name: string;
    quantity: string;
    unit_cost: string;
    created_at: string;
    warehouse: { id: string; name: string };
  }>;
  parts_cost: string;
  profit: string | null;
}

export interface RepairInput {
  clientId?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  deviceId?: string;
  deviceModel?: string;
  imei?: string;
  deviceColor?: string;
  accessories?: string;
  reportedIssue?: string;
  diagnosis?: string;
  intakeChecklist?: Record<string, boolean | string>;
  technicianName?: string;
  estimateAmount?: number;
  finalAmount?: number;
  isWarranty?: boolean;
  warrantyDays?: number;
  promisedAt?: string;
  branchId?: string;
  warehouseId?: string;
}

export interface PublicRepair {
  orderNumber: string;
  status: RepairStatus;
  statusLabel: string;
  customerFirstName: string;
  deviceModel: string;
  reportedIssue: string;
  amount: string | null;
  isWarranty: boolean;
  promisedAt: string | null;
  receivedAt: string;
  readyAt: string | null;
  deliveredAt: string | null;
  shop: { name: string; phone: string | null; branch: string | null };
  events: Array<{ status: RepairStatus | null; statusLabel: string | null; note: string | null; createdAt: string }>;
}

export interface AppleSummary {
  rate: { rate: string; source: string; created_at: string } | null;
  devices: {
    onHand: number;
    inStock: number;
    inRepair: number;
    stockCostUsd: string;
    stockValueUsd: string;
    lowBattery: number;
    aged: number;
    withoutPrice: number;
    byCondition: Record<string, number>;
  };
  sales30d: {
    units: number;
    revenueUsd: string;
    profitUsd: string;
    topModels: Array<{ model: string; units: number }>;
  };
  repairs: {
    open: number;
    byStatus: Record<string, number>;
    overdue: number;
    delivered30d: number;
    revenue30d: string;
    profit30d: string;
  };
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const appleService = {
  async summary() {
    return (await apiFetch<ApiEnvelope<AppleSummary>>('/apple/summary')).data;
  },
  async updateBusinessProfile(input: { businessVertical: BusinessVertical; businessProfile?: AppleBusinessProfile }) {
    return (await apiFetch<ApiEnvelope<unknown>>('/business-profile', json('PUT', input))).data;
  },
};

export const devicesService = {
  async list(params?: { status?: string; search?: string; condition?: string }) {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.search) query.set('search', params.search);
    if (params?.condition) query.set('condition', params.condition);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return (await apiFetch<ApiEnvelope<Device[]>>(`/apple/devices${suffix}`)).data;
  },
  async get(id: string) {
    return (await apiFetch<ApiEnvelope<DeviceDetail>>(`/apple/devices/${id}`)).data;
  },
  async lookup(term: string) {
    return (await apiFetch<ApiEnvelope<DeviceLookup>>(`/apple/devices/lookup?q=${encodeURIComponent(term)}`)).data;
  },
  async create(input: DeviceInput) {
    return (await apiFetch<ApiEnvelope<Device>>('/apple/devices', json('POST', input))).data;
  },
  async bulkCreate(devices: DeviceInput[]) {
    return (await apiFetch<ApiEnvelope<{ created: number }>>('/apple/devices/bulk', json('POST', { devices }))).data;
  },
  async update(id: string, input: Partial<DeviceInput>) {
    return (await apiFetch<ApiEnvelope<Device>>(`/apple/devices/${id}`, json('PATCH', input))).data;
  },
  async changeStatus(id: string, status: 'IN_STOCK' | 'RESERVED' | 'IN_REPAIR' | 'RETURNED', note?: string) {
    return (await apiFetch<ApiEnvelope<Device>>(`/apple/devices/${id}/status`, json('POST', { status, note }))).data;
  },
  async remove(id: string) {
    return (await apiFetch<ApiEnvelope<{ deleted: boolean }>>(`/apple/devices/${id}`, { method: 'DELETE' })).data;
  },
};

export const exchangeRateService = {
  async current() {
    return (
      await apiFetch<ApiEnvelope<{ current: ExchangeRateEntry | null; history: ExchangeRateEntry[] }>>(
        '/apple/exchange-rate',
      )
    ).data;
  },
  async market() {
    return (await apiFetch<ApiEnvelope<MarketRate[]>>('/apple/exchange-rate/market')).data;
  },
  async set(rate: number, source = 'MANUAL') {
    return (await apiFetch<ApiEnvelope<ExchangeRateEntry>>('/apple/exchange-rate', json('POST', { rate, source }))).data;
  },
};

export const repairsService = {
  async list(params?: { status?: string; search?: string }) {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.search) query.set('search', params.search);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return (
      await apiFetch<ApiEnvelope<{ orders: RepairOrder[]; counts: Record<string, number> }>>(
        `/apple/repairs${suffix}`,
      )
    ).data;
  },
  async get(id: string) {
    return (await apiFetch<ApiEnvelope<RepairOrderDetail>>(`/apple/repairs/${id}`)).data;
  },
  async create(input: RepairInput) {
    return (await apiFetch<ApiEnvelope<{ id: string; order_number: string }>>('/apple/repairs', json('POST', input))).data;
  },
  async update(id: string, input: RepairInput) {
    return (await apiFetch<ApiEnvelope<RepairOrderDetail>>(`/apple/repairs/${id}`, json('PATCH', input))).data;
  },
  async changeStatus(id: string, status: RepairStatus, note?: string, visibleToCustomer = true) {
    return (
      await apiFetch<ApiEnvelope<RepairOrderDetail>>(
        `/apple/repairs/${id}/status`,
        json('POST', { status, note, visibleToCustomer }),
      )
    ).data;
  },
  async addNote(id: string, note: string, visibleToCustomer: boolean) {
    return (
      await apiFetch<ApiEnvelope<RepairOrderDetail>>(`/apple/repairs/${id}/notes`, json('POST', { note, visibleToCustomer }))
    ).data;
  },
  async addPart(id: string, input: { productId: string; variantId?: string; quantity: number; warehouseId?: string }) {
    return (await apiFetch<ApiEnvelope<RepairOrderDetail>>(`/apple/repairs/${id}/parts`, json('POST', input))).data;
  },
  async removePart(id: string, partId: string) {
    return (
      await apiFetch<ApiEnvelope<RepairOrderDetail>>(`/apple/repairs/${id}/parts/${partId}`, { method: 'DELETE' })
    ).data;
  },
  async charge(id: string, branchId: string, warehouseId: string) {
    return (
      await apiFetch<ApiEnvelope<{ id: string }>>(`/apple/repairs/${id}/charge`, json('POST', { branchId, warehouseId }))
    ).data;
  },
  async track(token: string) {
    return (await apiFetch<ApiEnvelope<PublicRepair>>(`/public/repairs/${encodeURIComponent(token)}`)).data;
  },
};
