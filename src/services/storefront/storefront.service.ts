import { storefrontFetch } from '@/lib/storefront-api';

export type Availability = 'AVAILABLE' | 'LOW_STOCK' | 'OUT_OF_STOCK' | null;

export interface StorefrontCatalog {
  slug: string;
  displayName: string;
  description: string | null;
  logoUrl: string | null;
  whatsapp: string | null;
  showPrices: boolean;
  showAvailability: boolean;
  /** The store also lists IMEI devices (iPhone shops). */
  showDevices?: boolean;
  contactEmail: string | null;
  checkout: StorefrontCheckoutConfig;
}

/** One device listing: grouped new units or a single used unit. */
export interface StorefrontDevice {
  id: string;
  kind: 'GROUP' | 'UNIT';
  title: string;
  model: string;
  capacity: string | null;
  color: string | null;
  condition: string;
  conditionLabel: string;
  grade: string | null;
  batteryHealth: number | null;
  priceArs: string | null;
  priceUsd: string | null;
  availability: 'AVAILABLE' | 'LOW_STOCK' | null;
  maxQuantity: number;
  photos: string[];
}

export type DeviceOrderLine = { listingId: string; quantity: number };

export type PaymentMethod = 'MERCADOPAGO' | 'TRANSFER' | 'CASH' | 'TO_AGREE';
export type DeliveryMethod = 'PICKUP' | 'LOCAL_DELIVERY' | 'SHIPPING';
export type ProductSort = 'relevance' | 'price_asc' | 'price_desc' | 'name' | 'newest';

export interface StorefrontCheckoutConfig {
  paymentMethods: Array<{
    method: PaymentMethod;
    discountPercent: number;
    maxInstallments: number | null;
  }>;
  delivery: {
    pickup: { address: string | null; instructions: string | null } | null;
    localDelivery: { area: string | null; price: number } | null;
    nationwide: boolean;
    freeShippingFrom: number | null;
  };
  minOrderAmount: number | null;
}

export interface ShippingOption {
  id: string;
  method: DeliveryMethod;
  label: string;
  description: string | null;
  price: number;
  originalPrice: number;
  eta: string | null;
  carrier: string | null;
  service: string | null;
}

export interface CheckoutAddress {
  street: string;
  number: string;
  floor?: string;
  city: string;
  province: string;
  postalCode: string;
  notes?: string;
}

export interface PublicOrder {
  orderNumber: string;
  publicToken: string;
  status: string;
  createdAt: string;
  customerName: string;
  items: Array<{
    productId: string;
    productName: string;
    variantLabel: string | null;
    quantity: string;
    unitPrice: string;
    subtotal: string;
  }>;
  subtotal: string;
  discount: string;
  shippingCost: string;
  total: string;
  delivery: {
    method: DeliveryMethod;
    label: string | null;
    address: CheckoutAddress | null;
    pickup: { address: string | null; instructions: string | null } | null;
  };
  payment: {
    method: PaymentMethod;
    status: string;
    paidAt: string | null;
    canPayOnline: boolean;
    transfer: { alias: string | null; cbu: string | null; holder: string | null; bank: string | null } | null;
  };
  fulfillment: {
    status: string;
    carrier: string | null;
    trackingNumber: string | null;
    trackingUrl: string | null;
    shippedAt: string | null;
    deliveredAt: string | null;
  };
  whatsapp: string | null;
}

export interface StorefrontCategory {
  id: string;
  name: string;
}

export interface StorefrontVariant {
  id: string;
  label: string;
  availability: Availability;
  inStock: boolean;
}

export interface StorefrontProduct {
  id: string;
  name: string;
  description: string | null;
  unit: string;
  imageUrl: string | null;
  featured: boolean;
  category: StorefrontCategory | null;
  price: string | null;
  availability: Availability;
  inStock: boolean;
  variants: StorefrontVariant[] | null;
}

export interface StorefrontProductPage {
  items: StorefrontProduct[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

export interface SubmitOrderInput {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  notes?: string;
  customerDocument?: string;
  delivery?: { optionId: string; address?: CheckoutAddress };
  paymentMethod?: PaymentMethod;
  items: Array<{ productId: string; variantId?: string; quantity: number }>;
  devices?: DeviceOrderLine[];
}

export interface SubmitOrderResult {
  orderNumber: string;
  publicToken: string;
  status: string;
  paymentMethod: PaymentMethod;
  subtotal: string;
  discount: string;
  shippingCost: string;
  total: string;
  paymentUrl: string | null;
  paymentError: string | null;
  createdAt: string;
  items: Array<{
    productName: string;
    variantLabel: string | null;
    quantity: string;
    unitPrice: string;
    subtotal: string;
  }>;
}

export const storefrontService = {
  getCatalog(slug: string) {
    return storefrontFetch<StorefrontCatalog>(`/${encodeURIComponent(slug)}`);
  },
  listCategories(slug: string) {
    return storefrontFetch<StorefrontCategory[]>(
      `/${encodeURIComponent(slug)}/categories`,
    );
  },
  listProducts(
    slug: string,
    params?: { search?: string; categoryId?: string; page?: number; sort?: ProductSort },
  ) {
    const query = new URLSearchParams();
    if (params?.sort && params.sort !== 'relevance') query.set('sort', params.sort);
    if (params?.search) query.set('search', params.search);
    if (params?.categoryId) query.set('categoryId', params.categoryId);
    query.set('page', String(params?.page ?? 1));
    query.set('limit', '24');
    return storefrontFetch<StorefrontProductPage>(
      `/${encodeURIComponent(slug)}/products?${query.toString()}`,
    );
  },
  getProduct(slug: string, productId: string) {
    return storefrontFetch<StorefrontProduct>(
      `/${encodeURIComponent(slug)}/products/${encodeURIComponent(productId)}`,
    );
  },
  listDevices(slug: string) {
    return storefrontFetch<StorefrontDevice[]>(`/${encodeURIComponent(slug)}/devices`);
  },
  getDevice(slug: string, listingId: string) {
    return storefrontFetch<StorefrontDevice>(
      `/${encodeURIComponent(slug)}/devices/${encodeURIComponent(listingId)}`,
    );
  },
  submitOrder(slug: string, input: SubmitOrderInput) {
    return storefrontFetch<SubmitOrderResult>(`/${encodeURIComponent(slug)}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },
  quoteShipping(
    slug: string,
    input: {
      postalCode: string;
      province: string;
      city?: string;
      items: Array<{ productId: string; variantId?: string; quantity: number }>;
      devices?: DeviceOrderLine[];
    },
  ) {
    return storefrontFetch<{ options: ShippingOption[]; productsSubtotal: number }>(
      `/${encodeURIComponent(slug)}/shipping/quote`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      },
    );
  },
  getOrder(slug: string, token: string) {
    return storefrontFetch<PublicOrder>(
      `/${encodeURIComponent(slug)}/orders/${encodeURIComponent(token)}`,
    );
  },
  retryPayment(slug: string, token: string) {
    return storefrontFetch<{ paymentUrl: string }>(
      `/${encodeURIComponent(slug)}/orders/${encodeURIComponent(token)}/pay`,
      { method: 'POST' },
    );
  },
};

export const AR_PROVINCES: Record<string, string> = {
  C: 'Ciudad Autónoma de Buenos Aires',
  B: 'Buenos Aires',
  K: 'Catamarca',
  H: 'Chaco',
  U: 'Chubut',
  X: 'Córdoba',
  W: 'Corrientes',
  E: 'Entre Ríos',
  P: 'Formosa',
  Y: 'Jujuy',
  L: 'La Pampa',
  F: 'La Rioja',
  M: 'Mendoza',
  N: 'Misiones',
  Q: 'Neuquén',
  R: 'Río Negro',
  A: 'Salta',
  J: 'San Juan',
  D: 'San Luis',
  Z: 'Santa Cruz',
  S: 'Santa Fe',
  G: 'Santiago del Estero',
  V: 'Tierra del Fuego',
  T: 'Tucumán',
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  MERCADOPAGO: 'Mercado Pago',
  TRANSFER: 'Transferencia bancaria',
  CASH: 'Efectivo',
  TO_AGREE: 'A coordinar con el vendedor',
};
