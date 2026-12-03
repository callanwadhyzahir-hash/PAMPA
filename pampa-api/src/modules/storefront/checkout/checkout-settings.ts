/**
 * Checkout configuration stored as JSON on `catalog.payment_settings` and
 * `catalog.shipping_settings`. Everything read from the database goes through
 * `parse*` so a partial/legacy/corrupted JSON value always yields a complete,
 * safe object. Secrets (Mercado Pago / Envia credentials) never live here —
 * they are separate encrypted columns.
 */

/** ISO 3166-2:AR jurisdiction codes (the letter after "AR-"). */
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

export const ENVIA_CARRIERS = ['andreani', 'oca', 'correoArgentino'] as const;
export type EnviaCarrier = (typeof ENVIA_CARRIERS)[number];

export const PAYMENT_METHODS = [
  'MERCADOPAGO',
  'TRANSFER',
  'CASH',
  'TO_AGREE',
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const DELIVERY_METHODS = [
  'PICKUP',
  'LOCAL_DELIVERY',
  'SHIPPING',
] as const;
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number];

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
  /** "Coordinar con el vendedor" — the legacy behaviour, on by default. */
  toAgree: { enabled: boolean };
}

export interface ShippingSettings {
  pickup: {
    enabled: boolean;
    address: string | null;
    instructions: string | null;
  };
  local: {
    enabled: boolean;
    price: number;
    area: string | null;
    /** Postal codes (exact, digits only) where local delivery applies. Empty = anywhere the buyer says. */
    postalCodes: string[];
    eta: string | null;
  };
  national: {
    enabled: boolean;
    defaultPrice: number;
    /** Province code -> price override. */
    provincePrices: Record<string, number>;
    eta: string | null;
  };
  /** Free shipping (local + national + carriers) from this products subtotal. */
  freeShippingFrom: number | null;
  envia: {
    enabled: boolean;
    sandbox: boolean;
    carriers: EnviaCarrier[];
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

type Json = Record<string, unknown>;

function obj(value: unknown): Json {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Json)
    : {};
}

function bool(value: unknown, fallback: boolean) {
  return typeof value === 'boolean' ? value : fallback;
}

function num(value: unknown, fallback: number, min = 0, max = 1e9) {
  const parsed = typeof value === 'string' ? Number(value) : value;
  if (typeof parsed !== 'number' || !Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

function str(value: unknown, max = 200): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed ? trimmed.slice(0, max) : null;
}

function digits(value: unknown, max = 10): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const only = String(value).replace(/\D/g, '');
  return only ? only.slice(0, max) : null;
}

export function normalizePostalCode(value: unknown): string | null {
  // Argentine CPA ("B1636ABC") or legacy 4-digit code -> the 4 digits.
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const raw = String(value).toUpperCase().replace(/\s/g, '');
  const cpa = /^[A-Z](\d{4})[A-Z]{3}$/.exec(raw);
  if (cpa) return cpa[1];
  const only = raw.replace(/\D/g, '');
  return only.length >= 4 && only.length <= 5 ? only.slice(0, 4) : null;
}

export function parsePaymentSettings(raw: unknown): PaymentSettings {
  const root = obj(raw);
  const mp = obj(root.mercadopago);
  const transfer = obj(root.transfer);
  const cash = obj(root.cash);
  const toAgree = obj(root.toAgree);
  return {
    mercadopago: {
      enabled: bool(mp.enabled, false),
      maxInstallments: Math.round(num(mp.maxInstallments, 12, 1, 24)),
    },
    transfer: {
      enabled: bool(transfer.enabled, false),
      alias: str(transfer.alias, 60),
      cbu: digits(transfer.cbu, 22),
      holder: str(transfer.holder, 120),
      bank: str(transfer.bank, 80),
      discountPercent: num(transfer.discountPercent, 0, 0, 50),
    },
    cash: {
      enabled: bool(cash.enabled, false),
      discountPercent: num(cash.discountPercent, 0, 0, 50),
    },
    toAgree: { enabled: bool(toAgree.enabled, true) },
  };
}

export function parseShippingSettings(raw: unknown): ShippingSettings {
  const root = obj(raw);
  const pickup = obj(root.pickup);
  const local = obj(root.local);
  const national = obj(root.national);
  const envia = obj(root.envia);
  const origin = obj(envia.origin);
  const provincePrices: Record<string, number> = {};
  for (const [code, price] of Object.entries(obj(national.provincePrices))) {
    if (code in AR_PROVINCES) {
      const value = num(price, -1, -1);
      if (value >= 0) provincePrices[code] = value;
    }
  }
  const carriers = Array.isArray(envia.carriers)
    ? envia.carriers.filter((c): c is EnviaCarrier =>
        (ENVIA_CARRIERS as readonly string[]).includes(c as string),
      )
    : [...ENVIA_CARRIERS];
  const freeFrom = num(root.freeShippingFrom, -1, -1);
  const originProvince = str(origin.province, 2);
  return {
    pickup: {
      enabled: bool(pickup.enabled, true),
      address: str(pickup.address, 250),
      instructions: str(pickup.instructions, 300),
    },
    local: {
      enabled: bool(local.enabled, false),
      price: num(local.price, 0),
      area: str(local.area, 200),
      postalCodes: Array.isArray(local.postalCodes)
        ? [
            ...new Set(
              local.postalCodes
                .map((code) => normalizePostalCode(code))
                .filter((code): code is string => code !== null),
            ),
          ].slice(0, 200)
        : [],
      eta: str(local.eta, 80),
    },
    national: {
      enabled: bool(national.enabled, false),
      defaultPrice: num(national.defaultPrice, 0),
      provincePrices,
      eta: str(national.eta, 80),
    },
    freeShippingFrom: freeFrom > 0 ? freeFrom : null,
    envia: {
      enabled: bool(envia.enabled, false),
      sandbox: bool(envia.sandbox, false),
      carriers:
        carriers.length > 0 ? [...new Set(carriers)] : [...ENVIA_CARRIERS],
      origin: {
        name: str(origin.name, 120),
        phone: str(origin.phone, 40),
        street: str(origin.street, 150),
        number: str(origin.number, 20),
        city: str(origin.city, 100),
        province:
          originProvince && originProvince.toUpperCase() in AR_PROVINCES
            ? originProvince.toUpperCase()
            : null,
        postalCode: normalizePostalCode(origin.postalCode),
      },
      itemWeightKg: num(envia.itemWeightKg, 0.5, 0.05, 50),
      packageLengthCm: num(envia.packageLengthCm, 30, 1, 200),
      packageWidthCm: num(envia.packageWidthCm, 20, 1, 200),
      packageHeightCm: num(envia.packageHeightCm, 15, 1, 200),
    },
  };
}
