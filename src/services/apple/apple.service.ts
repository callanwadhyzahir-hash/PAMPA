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
  cost_usd?: string;
  price_usd: string;
  wholesale_price_usd: string | null;
  status: DeviceStatus;
  origin: DeviceOrigin;
  supplier: string | null;
  /** Null = the company default for its condition. */
  warranty_days: number | null;
  sold_at: string | null;
  sold_price_usd: string | null;
  warranty_until: string | null;
  /** Seller photos of this unit; shown before the catalog image. */
  photos: DevicePhoto[];
  hidden_from_store: boolean;
  created_at: string;
  warehouse: { id: string; name: string } | null;
}

export interface DevicePhoto {
  id: string;
  url: string;
  pathname: string;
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
  /** Omitted on update by users without costs.read (the API ignores it anyway). */
  costUsd?: number;
  priceUsd: number;
  wholesalePriceUsd?: number;
  warehouseId?: string;
  origin?: 'PURCHASE' | 'CONSIGNMENT';
  supplier?: string;
  warrantyDays?: number | null;
  notes?: string;
  hiddenFromStore?: boolean;
  /** Theft check done at intake (create only). */
  imeiCheck?: ImeiCheckInput;
}

export type EnacomResult = 'CLEAN' | 'BLOCKED' | 'NOT_CHECKED';

export interface ImeiCheckInput {
  enacom: EnacomResult;
  /** true = Buscar mi iPhone / Google account removed, false = still linked. */
  accountLockOff?: boolean;
  sellerName?: string;
  sellerDocument?: string;
}

export interface TacHint {
  tac: string;
  model: string | null;
  matches: number;
}

export interface IntakeRegisterRow {
  id: string;
  created_at: string;
  imei: string | null;
  serial_number: string | null;
  model: string;
  capacity: string | null;
  color: string | null;
  condition: DeviceCondition;
  origin: string;
  supplier: string | null;
  status: DeviceStatus;
  sold_at: string | null;
  imei_check: string | null;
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

export type LockType = 'NONE' | 'PIN' | 'PASSWORD' | 'PATTERN';
export type RepairPriority = 'NORMAL' | 'URGENT';
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface RepairOrder {
  id: string;
  order_number: string;
  status: RepairStatus;
  customer_name: string;
  customer_phone: string | null;
  device_model: string;
  device_brand: string | null;
  imei: string | null;
  reported_issue: string;
  technician_name: string | null;
  priority: RepairPriority;
  approval_status: ApprovalStatus | null;
  deposit_amount: string | null;
  estimate_amount: string | null;
  final_amount: string | null;
  is_warranty: boolean;
  promised_at: string | null;
  received_at: string;
  ready_at: string | null;
  delivered_at: string | null;
  tracking_token: string;
  sale_id: string | null;
  /** Open part requests (status only in lists). */
  repair_part_request?: Array<{ status: PartRequestStatus }>;
}

export type PartRequestStatus = 'PENDING' | 'ORDERED' | 'ARRIVED' | 'CANCELLED';

export interface RepairPartRequest {
  id: string;
  description: string;
  quantity: string;
  status: PartRequestStatus;
  created_at: string;
  arrived_at: string | null;
  product: { id: string; code: string; name: string } | null;
  purchase_order_item: {
    purchase_order: { id: string; code: string; supplier: { name: string } };
  } | null;
}

export interface RepairOrderDetail extends RepairOrder {
  /** Automatic WhatsApp with the tracking link; null = not sent automatically. */
  tracking_notice: 'SENT' | 'FAILED' | null;
  repair_part_request: RepairPartRequest[];
  customer_email: string | null;
  device_color: string | null;
  accessories: string | null;
  diagnosis: string | null;
  intake_checklist: Record<string, boolean | string> | null;
  warranty_days: number;
  lock_type: LockType;
  lock_code: string | null;
  approval_decided_at: string | null;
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
  deposit_sale: { id: string; sale_number: string; status: string; total: string } | null;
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
    unit_cost?: string;
    created_at: string;
    warehouse: { id: string; name: string };
  }>;
  parts_cost?: string;
  profit?: string | null;
  balance: string | null;
}

export interface RepairInput {
  clientId?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  deviceId?: string;
  deviceModel?: string;
  deviceBrand?: string;
  lockType?: LockType;
  lockCode?: string;
  priority?: RepairPriority;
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
  depositAmount: string | null;
  approvalStatus: ApprovalStatus | null;
  canDecide: boolean;
  diagnosis: string | null;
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
    stockCostUsd?: string;
    stockValueUsd: string;
    lowBattery: number;
    aged: number;
    withoutPrice: number;
    byCondition: Record<string, number>;
  };
  sales30d: {
    units: number;
    revenueUsd?: string;
    profitUsd?: string;
    topModels: Array<{ model: string; units: number }>;
  };
  repairs: {
    open: number;
    byStatus: Record<string, number>;
    overdue: number;
    delivered30d: number;
    revenue30d?: string;
    profit30d?: string;
  };
  warranties: { active: number; expiring30d: number };
}

export type WarrantyState = 'ACTIVE' | 'EXPIRED' | 'VOID';

export interface Warranty {
  id: string;
  warranty_number: string;
  device_id: string;
  sale_id: string;
  client_id: string | null;
  customer_name: string;
  customer_document: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  device_description: string;
  imei: string | null;
  serial_number: string | null;
  condition: DeviceCondition;
  grade: string | null;
  battery_health: number | null;
  days: number;
  starts_at: string;
  ends_at: string;
  public_token: string;
  status: 'ACTIVE' | 'VOID';
  voided_at: string | null;
  void_reason: string | null;
  created_at: string;
  sale: { sale_number: string };
  device: WarrantyDeviceImage;
  state: WarrantyState;
  days_left: number;
  terms?: string;
}

/** What the certificate needs to show the unit's picture. */
export interface WarrantyDeviceImage {
  model: string;
  color: string | null;
  photo_url: string | null;
}

export interface WarrantySettings {
  days: Record<DeviceCondition, number>;
  terms: string;
}

export interface PublicWarranty {
  number: string;
  state: WarrantyState;
  daysLeft: number;
  customerName: string;
  device: string;
  imei: string | null;
  serialNumber: string | null;
  condition: DeviceCondition;
  grade: string | null;
  batteryHealth: number | null;
  days: number;
  startsAt: string;
  endsAt: string;
  terms: string;
  saleNumber: string;
  deviceImage: WarrantyDeviceImage;
  shop: { name: string; taxId: string; phone: string | null; email: string | null };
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
  async tacHint(imei: string) {
    return (await apiFetch<ApiEnvelope<TacHint>>(`/apple/devices/tac/${encodeURIComponent(imei)}`)).data;
  },
  async intakeRegister(range: { from?: string; to?: string }) {
    const query = new URLSearchParams();
    if (range.from) query.set('from', range.from);
    if (range.to) query.set('to', range.to);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return (await apiFetch<ApiEnvelope<IntakeRegisterRow[]>>(`/apple/devices/register${suffix}`)).data;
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
  async uploadPhoto(id: string, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return (await apiFetch<ApiEnvelope<{ photos: DevicePhoto[] }>>(`/apple/devices/${id}/photos`, { method: 'POST', body: formData })).data;
  },
  async removePhoto(id: string, photoId: string) {
    return (await apiFetch<ApiEnvelope<{ photos: DevicePhoto[] }>>(`/apple/devices/${id}/photos/${photoId}`, { method: 'DELETE' })).data;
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
  async chargeDeposit(id: string, amount: number, branchId: string, warehouseId: string) {
    return (
      await apiFetch<ApiEnvelope<{ id: string }>>(`/apple/repairs/${id}/deposit`, json('POST', { amount, branchId, warehouseId }))
    ).data;
  },
  async decide(token: string, decision: 'APPROVED' | 'REJECTED') {
    return (
      await apiFetch<ApiEnvelope<PublicRepair>>(`/public/repairs/${encodeURIComponent(token)}/approval`, json('POST', { decision }))
    ).data;
  },
  async track(token: string) {
    return (await apiFetch<ApiEnvelope<PublicRepair>>(`/public/repairs/${encodeURIComponent(token)}`)).data;
  },
};

export const warrantiesService = {
  async list(params?: { status?: string; search?: string; saleId?: string; deviceId?: string }) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params ?? {})) if (value) query.set(key, value);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return (
      await apiFetch<ApiEnvelope<{ warranties: Warranty[]; counts: Record<string, number> }>>(
        `/apple/warranties${suffix}`,
      )
    ).data;
  },
  async get(id: string) {
    return (await apiFetch<ApiEnvelope<Warranty>>(`/apple/warranties/${id}`)).data;
  },
  async settings() {
    return (
      await apiFetch<ApiEnvelope<WarrantySettings & { defaults: WarrantySettings }>>('/apple/warranties/settings')
    ).data;
  },
  async updateSettings(input: WarrantySettings) {
    return (
      await apiFetch<ApiEnvelope<WarrantySettings & { defaults: WarrantySettings }>>(
        '/apple/warranties/settings',
        json('PUT', input),
      )
    ).data;
  },
  async publicCertificate(token: string) {
    return (await apiFetch<ApiEnvelope<PublicWarranty>>(`/public/warranties/${encodeURIComponent(token)}`)).data;
  },
};

export type ImeiCheckStatus = 'CLEAN' | 'BLACKLISTED' | 'UNKNOWN' | 'FAILED';

export interface ImeiCheck {
  id: string;
  imei: string;
  status: ImeiCheckStatus;
  icloud_lock: boolean | null;
  model_name: string | null;
  raw: unknown;
  created_at: string;
  cached?: boolean;
}

export interface ImeiQuota {
  monthlyIncluded: number;
  usedPeriod: number;
  monthlyRemaining: number;
  extraBalance: number;
  available: number;
  periodEnd: string;
}

export const imeiChecksService = {
  async settings() {
    return (
      await apiFetch<ApiEnvelope<{ configured: boolean; findMy: boolean; dailyLimit: number; quota: ImeiQuota }>>(
        '/apple/imei-checks/settings',
      )
    ).data;
  },
  async history() {
    return (await apiFetch<ApiEnvelope<ImeiCheck[]>>('/apple/imei-checks')).data;
  },
  async check(imei: string, apple = false) {
    return (await apiFetch<ApiEnvelope<ImeiCheck>>('/apple/imei-checks', json('POST', { imei, apple }))).data;
  },
};
