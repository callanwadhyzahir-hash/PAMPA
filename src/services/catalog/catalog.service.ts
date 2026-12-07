import { apiFetch } from '@/services/api';

interface ApiEnvelope<T> {
  data: T;
}

export interface Catalog {
  id: string;
  company_id: string;
  branch_id: string;
  warehouse_id: string;
  slug: string;
  display_name: string;
  description: string | null;
  logo_url: string | null;
  whatsapp: string | null;
  contact_email: string | null;
  is_enabled: boolean;
  show_prices: boolean;
  show_availability: boolean;
  show_devices: boolean;
  branch: { id: string; name: string; code: string };
  warehouse: { id: string; name: string; code: string };
}

export interface CatalogStatus {
  catalog: Catalog | null;
  publishedProducts: number;
  configured: boolean;
}

export interface UpsertCatalogInput {
  branchId: string;
  warehouseId: string;
  slug: string;
  displayName: string;
  description?: string;
  whatsapp?: string;
  contactEmail?: string;
  isEnabled: boolean;
  showPrices: boolean;
  showAvailability: boolean;
  showDevices?: boolean;
}

export interface PaymentSettings {
  mercadopago: { enabled: boolean; maxInstallments: number };
  transfer: {
    enabled: boolean;
    alias: string | null;
    cbu: string | null;
    holder: string | null;
    bank: string | null;
    discountPercent: number;
  };
  cash: { enabled: boolean; discountPercent: number };
  toAgree: { enabled: boolean };
}

export interface ShippingSettings {
  pickup: { enabled: boolean; address: string | null; instructions: string | null };
  local: { enabled: boolean; price: number; area: string | null; postalCodes: string[]; eta: string | null };
  national: {
    enabled: boolean;
    defaultPrice: number;
    provincePrices: Record<string, number>;
    eta: string | null;
  };
  freeShippingFrom: number | null;
  envia: {
    enabled: boolean;
    sandbox: boolean;
    carriers: string[];
    origin: {
      name: string | null;
      phone: string | null;
      street: string | null;
      number: string | null;
      city: string | null;
      province: string | null;
      postalCode: string | null;
    };
    itemWeightKg: number;
    packageLengthCm: number;
    packageWidthCm: number;
    packageHeightCm: number;
  };
}

export interface CheckoutSettings {
  paymentSettings: PaymentSettings;
  shippingSettings: ShippingSettings;
  minOrderAmount: number | null;
  mercadopago: {
    connected: boolean;
    userId: string | null;
    publicKey: string | null;
    connectedAt: string | null;
    webhookUrl: string | null;
  };
  envia: { connected: boolean };
  encryptionReady: boolean;
  provinces: Record<string, string>;
  carriers: string[];
}

function jsonRequest(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

export interface TradeInSettings {
  enabled: boolean;
  validityHours: number;
  prices: Record<string, Record<string, number>>;
  conditionPercent: Record<string, number>;
  batteryPercent: Record<string, number>;
  faultPercent: number;
  accessoryBonusUsd: Record<string, number>;
  notes: string;
}

export const tradeInSettingsService = {
  async get() {
    return (await apiFetch<ApiEnvelope<TradeInSettings>>('/catalog/trade-in')).data;
  },
  async update(input: TradeInSettings) {
    return (await apiFetch<ApiEnvelope<TradeInSettings>>('/catalog/trade-in', jsonRequest('PUT', input))).data;
  },
};

export const catalogCheckoutService = {
  async get() {
    return (await apiFetch<ApiEnvelope<CheckoutSettings>>('/catalog/checkout')).data;
  },
  async update(input: {
    paymentSettings: PaymentSettings;
    shippingSettings: ShippingSettings;
    minOrderAmount: number | null;
  }) {
    return (await apiFetch<ApiEnvelope<CheckoutSettings>>('/catalog/checkout', jsonRequest('PUT', input))).data;
  },
  async connectMercadoPago(accessToken: string, publicKey?: string) {
    return (
      await apiFetch<ApiEnvelope<CheckoutSettings>>(
        '/catalog/checkout/mercadopago',
        jsonRequest('PUT', { accessToken, publicKey: publicKey || undefined }),
      )
    ).data;
  },
  async disconnectMercadoPago() {
    return (await apiFetch<ApiEnvelope<CheckoutSettings>>('/catalog/checkout/mercadopago', { method: 'DELETE' })).data;
  },
  async connectEnvia(apiKey: string) {
    return (await apiFetch<ApiEnvelope<CheckoutSettings>>('/catalog/checkout/envia', jsonRequest('PUT', { apiKey }))).data;
  },
  async disconnectEnvia() {
    return (await apiFetch<ApiEnvelope<CheckoutSettings>>('/catalog/checkout/envia', { method: 'DELETE' })).data;
  },
};

export const catalogService = {
  async getOwn() {
    return (await apiFetch<ApiEnvelope<CatalogStatus>>('/catalog')).data;
  },
  async upsert(input: UpsertCatalogInput) {
    return (
      await apiFetch<ApiEnvelope<Catalog>>('/catalog', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
    ).data;
  },
  async setProductsVisibility(productIds: string[], visible: boolean) {
    return (
      await apiFetch<ApiEnvelope<{ updated: number }>>(
        '/products/catalog-visibility',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productIds, visible }),
        },
      )
    ).data;
  },
};
