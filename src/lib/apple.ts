import type {
  Device,
  DeviceCondition,
  DeviceStatus,
  RepairStatus,
} from '@/services/apple/apple.service';

type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'info';

/** Common Apple models, offered as suggestions (any text is accepted). */
export const APPLE_MODELS = [
  'iPhone 16 Pro Max', 'iPhone 16 Pro', 'iPhone 16 Plus', 'iPhone 16', 'iPhone 16e',
  'iPhone 15 Pro Max', 'iPhone 15 Pro', 'iPhone 15 Plus', 'iPhone 15',
  'iPhone 14 Pro Max', 'iPhone 14 Pro', 'iPhone 14 Plus', 'iPhone 14',
  'iPhone 13 Pro Max', 'iPhone 13 Pro', 'iPhone 13', 'iPhone 13 mini',
  'iPhone 12 Pro Max', 'iPhone 12 Pro', 'iPhone 12', 'iPhone 12 mini',
  'iPhone 11 Pro Max', 'iPhone 11 Pro', 'iPhone 11',
  'iPhone SE (3.ª gen.)', 'iPhone SE (2.ª gen.)', 'iPhone XR', 'iPhone XS', 'iPhone X',
  'iPad Pro', 'iPad Air', 'iPad', 'iPad mini',
  'MacBook Air M1', 'MacBook Air M2', 'MacBook Air M3', 'MacBook Pro',
  'Apple Watch Series 10', 'Apple Watch Series 9', 'Apple Watch SE', 'Apple Watch Ultra 2',
  'AirPods Pro (2.ª gen.)', 'AirPods (4.ª gen.)',
];

export const APPLE_CAPACITIES = ['64 GB', '128 GB', '256 GB', '512 GB', '1 TB', '2 TB'];

export const APPLE_COLORS = [
  'Negro', 'Blanco', 'Medianoche', 'Blanco estelar', 'Azul', 'Rosa', 'Verde', 'Amarillo', 'Violeta', 'Rojo (PRODUCT)RED',
  'Grafito', 'Plata', 'Oro', 'Azul Sierra', 'Azul Pacífico', 'Morado oscuro',
  'Titanio natural', 'Titanio negro', 'Titanio blanco', 'Titanio azul', 'Titanio desierto', 'Gris espacial',
];

export const CONDITION_LABELS: Record<DeviceCondition, string> = {
  NEW_SEALED: 'Nuevo sellado',
  NEW_OPEN: 'Nuevo abierto',
  USED: 'Usado',
  REFURBISHED: 'Reacondicionado',
};

export const DEVICE_STATUS_LABELS: Record<DeviceStatus, string> = {
  IN_STOCK: 'En stock',
  RESERVED: 'Reservado',
  SOLD: 'Vendido',
  IN_REPAIR: 'En servicio técnico',
  RETURNED: 'Devuelto',
};

export const DEVICE_STATUS_VARIANT: Record<DeviceStatus, BadgeVariant> = {
  IN_STOCK: 'success',
  RESERVED: 'warning',
  SOLD: 'info',
  IN_REPAIR: 'warning',
  RETURNED: 'default',
};

export const ORIGIN_LABELS: Record<string, string> = {
  PURCHASE: 'Compra',
  TRADE_IN: 'Plan canje',
  CONSIGNMENT: 'Consignación',
};

export const REPAIR_STATUS_FLOW: RepairStatus[] = [
  'RECEIVED',
  'DIAGNOSING',
  'WAITING_APPROVAL',
  'WAITING_PARTS',
  'IN_REPAIR',
  'READY',
  'DELIVERED',
];

export const REPAIR_STATUS_LABELS: Record<RepairStatus, string> = {
  RECEIVED: 'Recibido',
  DIAGNOSING: 'En diagnóstico',
  WAITING_APPROVAL: 'Esperando aprobación',
  WAITING_PARTS: 'Esperando repuestos',
  IN_REPAIR: 'En reparación',
  READY: 'Listo para retirar',
  DELIVERED: 'Entregado',
  CANCELLED: 'Cancelado',
};

export const REPAIR_STATUS_VARIANT: Record<RepairStatus, BadgeVariant> = {
  RECEIVED: 'default',
  DIAGNOSING: 'info',
  WAITING_APPROVAL: 'warning',
  WAITING_PARTS: 'warning',
  IN_REPAIR: 'info',
  READY: 'success',
  DELIVERED: 'default',
  CANCELLED: 'danger',
};

/** What the technician checks when the device comes in. */
export const INTAKE_CHECKLIST = [
  { key: 'enciende', label: 'Enciende' },
  { key: 'pantalla', label: 'Pantalla sin daños' },
  { key: 'tactil', label: 'Táctil funciona' },
  { key: 'faceId', label: 'Face ID / Touch ID' },
  { key: 'camaras', label: 'Cámaras' },
  { key: 'audio', label: 'Parlante y micrófono' },
  { key: 'carga', label: 'Carga' },
  { key: 'senal', label: 'Señal / SIM' },
  { key: 'wifi', label: 'Wi-Fi / Bluetooth' },
  { key: 'botones', label: 'Botones' },
  { key: 'golpes', label: 'Sin golpes visibles' },
  { key: 'icloud', label: 'iCloud desvinculado' },
] as const;

export function isValidImei(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  if (!/^\d{15}$/.test(digits)) return false;
  let sum = 0;
  for (let index = 0; index < 15; index += 1) {
    let digit = Number(digits[14 - index]);
    if (index % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

export function deviceName(device: Pick<Device, 'model' | 'capacity' | 'color'>): string {
  return [device.model, device.capacity, device.color].filter(Boolean).join(' · ');
}

export function usd(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return `USD ${new Intl.NumberFormat('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(value))}`;
}

export function ars(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(Number(value));
}

export function toArs(usdValue: string | number | null | undefined, rate: number | null): number | null {
  if (usdValue === null || usdValue === undefined || !rate) return null;
  return Math.round(Number(usdValue) * rate * 100) / 100;
}

export function batteryTone(value: number | null): string {
  if (value === null) return 'text-muted-foreground';
  if (value >= 90) return 'text-success';
  if (value >= 80) return 'text-foreground';
  return 'text-warning';
}

export function daysSince(value: string): number {
  return Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
}

export function orderNumber(value: string | number): string {
  return `OS-${String(value).padStart(6, '0')}`;
}

export function formatDate(value: string | null | undefined, withTime = false): string {
  if (!value) return '—';
  return new Date(value).toLocaleString('es-AR', withTime ? { dateStyle: 'short', timeStyle: 'short' } : { dateStyle: 'short' });
}

export function warrantyState(device: Pick<Device, 'warranty_until' | 'status'>): {
  label: string;
  variant: BadgeVariant;
} | null {
  if (device.status !== 'SOLD' || !device.warranty_until) return null;
  const days = Math.ceil((new Date(device.warranty_until).getTime() - Date.now()) / 86_400_000);
  return days >= 0
    ? { label: `Garantía vigente · ${days} días`, variant: 'success' }
    : { label: 'Garantía vencida', variant: 'danger' };
}

/**
 * wa.me link with a prefilled message. Local Argentine numbers are turned
 * into the international mobile format WhatsApp expects (54 9 + area + number).
 */
export function whatsappLink(phone: string | null | undefined, text: string): string | null {
  if (!phone) return null;
  const hasPlus = phone.trim().startsWith('+');
  let digits = phone.replace(/\D/g, '');
  if (digits.length < 8) return null;
  if (!hasPlus && !digits.startsWith('54')) {
    digits = digits.replace(/^0/, '');
    // Drop the legacy "15" mobile prefix after a 2-4 digit area code (011 15 1234 5678).
    if (digits.length === 12) digits = digits.replace(/^(\d{2,4}?)15(\d{6,8})$/, '$1$2');
    digits = `549${digits}`;
  } else if (digits.startsWith('54') && !digits.startsWith('549') && digits.length === 12) {
    digits = `549${digits.slice(2)}`;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function trackingUrl(token: string): string {
  const origin = typeof window === 'undefined' ? 'https://pampa-erp.com' : window.location.origin;
  return `${origin}/r/${token}`;
}

export function warrantyNumber(value: string | number): string {
  return `GAR-${String(value).padStart(6, '0')}`;
}

export function warrantyUrl(token: string): string {
  const origin = typeof window === 'undefined' ? 'https://pampa-erp.com' : window.location.origin;
  return `${origin}/g/${token}`;
}

export const WARRANTY_STATE_LABELS = {
  ACTIVE: 'Vigente',
  EXPIRED: 'Vencida',
  VOID: 'Anulada',
} as const;

export const WARRANTY_STATE_VARIANT: Record<keyof typeof WARRANTY_STATE_LABELS, BadgeVariant> = {
  ACTIVE: 'success',
  EXPIRED: 'default',
  VOID: 'danger',
};

/** Prefilled WhatsApp message that delivers the certificate link. */
export function warrantyWhatsappText(
  warranty: { customer_name: string; device_description: string; days: number; ends_at: string; public_token: string; warranty_number: string },
  shop: string,
): string {
  const firstName = warranty.customer_name === 'Consumidor final' ? '' : ` ${warranty.customer_name.split(' ')[0]}`;
  return `¡Hola${firstName}! Gracias por tu compra en ${shop}. Este es el certificado de garantía de tu ${warranty.device_description}: ${warranty.days} días, válida hasta el ${formatDate(warranty.ends_at)} (${warrantyNumber(warranty.warranty_number)}). Guardalo, lo podés ver cuando quieras acá: ${warrantyUrl(warranty.public_token)}`;
}

