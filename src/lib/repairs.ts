import type { BusinessVertical } from '@/types/auth';
import type { ApprovalStatus, LockType, RepairOrder, RepairPriority } from '@/services/apple/apple.service';

import { APPLE_MODELS } from '@/lib/apple';

/**
 * Brands and best-selling models in Argentina, offered as suggestions on the
 * intake form (any text is accepted: new models appear every month).
 */
export const ANDROID_BRANDS: Record<string, string[]> = {
  Samsung: [
    'Galaxy A05', 'Galaxy A05s', 'Galaxy A06', 'Galaxy A10', 'Galaxy A11', 'Galaxy A12', 'Galaxy A13', 'Galaxy A14', 'Galaxy A15', 'Galaxy A16',
    'Galaxy A20', 'Galaxy A21s', 'Galaxy A22', 'Galaxy A23', 'Galaxy A24', 'Galaxy A25', 'Galaxy A26', 'Galaxy A30', 'Galaxy A31', 'Galaxy A32',
    'Galaxy A33', 'Galaxy A34', 'Galaxy A35', 'Galaxy A36', 'Galaxy A50', 'Galaxy A51', 'Galaxy A52', 'Galaxy A53', 'Galaxy A54', 'Galaxy A55', 'Galaxy A56',
    'Galaxy A70', 'Galaxy A71', 'Galaxy A72', 'Galaxy A73', 'Galaxy M14', 'Galaxy M23', 'Galaxy M34', 'Galaxy M54',
    'Galaxy S20', 'Galaxy S20 FE', 'Galaxy S21', 'Galaxy S21 FE', 'Galaxy S22', 'Galaxy S22 Ultra', 'Galaxy S23', 'Galaxy S23 FE', 'Galaxy S23 Ultra',
    'Galaxy S24', 'Galaxy S24 FE', 'Galaxy S24 Ultra', 'Galaxy S25', 'Galaxy S25 Ultra', 'Galaxy Note 10', 'Galaxy Note 20',
    'Galaxy Z Flip 5', 'Galaxy Z Flip 6', 'Galaxy Z Fold 5', 'Galaxy Z Fold 6', 'Galaxy Tab A9',
  ],
  Motorola: [
    'Moto E13', 'Moto E14', 'Moto E15', 'Moto E20', 'Moto E22', 'Moto E32', 'Moto E40',
    'Moto G04', 'Moto G05', 'Moto G13', 'Moto G14', 'Moto G15', 'Moto G20', 'Moto G22', 'Moto G23', 'Moto G24', 'Moto G24 Power',
    'Moto G30', 'Moto G31', 'Moto G32', 'Moto G34', 'Moto G35', 'Moto G41', 'Moto G42', 'Moto G50', 'Moto G51', 'Moto G52', 'Moto G53', 'Moto G54',
    'Moto G55', 'Moto G60', 'Moto G62', 'Moto G72', 'Moto G73', 'Moto G75', 'Moto G84', 'Moto G85', 'Moto G100', 'Moto G200',
    'Edge 20', 'Edge 30', 'Edge 40', 'Edge 40 Neo', 'Edge 50', 'Edge 50 Fusion', 'Edge 50 Pro', 'Edge 50 Ultra', 'Razr 40', 'Razr 50',
  ],
  Xiaomi: [
    'Redmi 9A', 'Redmi 9C', 'Redmi 10', 'Redmi 10C', 'Redmi 12', 'Redmi 12C', 'Redmi 13', 'Redmi 13C', 'Redmi 14C', 'Redmi A3', 'Redmi A5',
    'Redmi Note 9', 'Redmi Note 10', 'Redmi Note 10 Pro', 'Redmi Note 11', 'Redmi Note 11 Pro', 'Redmi Note 12', 'Redmi Note 12 Pro',
    'Redmi Note 13', 'Redmi Note 13 Pro', 'Redmi Note 13 Pro+', 'Redmi Note 14', 'Redmi Note 14 Pro', 'Redmi Note 14 Pro+',
    'POCO X5', 'POCO X6', 'POCO X6 Pro', 'POCO X7', 'POCO X7 Pro', 'POCO M5', 'POCO M6', 'POCO M6 Pro', 'POCO F5', 'POCO F6', 'POCO C65',
    'Xiaomi 13T', 'Xiaomi 14', 'Xiaomi 14T', 'Xiaomi 15',
  ],
  TCL: ['TCL 30', 'TCL 30 SE', 'TCL 40 SE', 'TCL 40 NxtPaper', 'TCL 403', 'TCL 405', 'TCL 406', 'TCL 50 SE', 'TCL 501', 'TCL 505'],
  Alcatel: ['Alcatel 1', 'Alcatel 1B', 'Alcatel 1S', 'Alcatel 1V', 'Alcatel 3L', 'Alcatel 3X'],
  ZTE: ['Blade A31', 'Blade A33', 'Blade A35', 'Blade A51', 'Blade A52', 'Blade A53', 'Blade A54', 'Blade A55', 'Blade A72', 'Blade V40', 'Blade V50'],
  Infinix: ['Hot 30', 'Hot 40', 'Hot 40i', 'Hot 50', 'Smart 7', 'Smart 8', 'Smart 9', 'Note 30', 'Note 40', 'Note 40 Pro'],
  Tecno: ['Spark 10', 'Spark 20', 'Spark 20 Pro', 'Spark 30', 'Camon 20', 'Camon 30', 'Pova 5', 'Pova 6'],
  Realme: ['C30', 'C35', 'C51', 'C53', 'C55', 'C61', 'C63', 'C67', 'Realme 11', 'Realme 12', 'Realme 12 Pro', 'Note 50', 'Note 60'],
  Oppo: ['A17', 'A38', 'A58', 'A60', 'A78', 'A79', 'Reno 10', 'Reno 11', 'Reno 12'],
  Honor: ['X6', 'X7', 'X8', 'X8a', 'X8b', 'X9a', 'X9b', 'Magic 6 Lite', 'Honor 90', 'Honor 200'],
  Huawei: ['P30 Lite', 'P40 Lite', 'Y6', 'Y7', 'Y9', 'Nova 9', 'Nova 11i', 'Nova Y70', 'Nova Y90'],
  Nokia: ['C12', 'C21', 'C22', 'C32', 'G10', 'G20', 'G21', 'G42'],
  LG: ['K22', 'K40', 'K41s', 'K42', 'K50', 'K51s', 'K52', 'K61', 'K62', 'Velvet'],
  'Google Pixel': ['Pixel 6', 'Pixel 6a', 'Pixel 7', 'Pixel 7a', 'Pixel 8', 'Pixel 8a', 'Pixel 9', 'Pixel 9 Pro'],
  Vivo: ['Y17s', 'Y27', 'Y36', 'V29', 'V30'],
  OnePlus: ['Nord CE 3', 'Nord CE 4', 'OnePlus 11', 'OnePlus 12'],
  Blu: ['G33', 'G43', 'G53', 'G63', 'C5L'],
  Philco: ['Hit P8', 'Hit P10', 'Hit P12'],
  Nubia: ['Neo 2', 'Neo 3', 'Music', 'V60'],
};

export const ANDROID_BRAND_NAMES = Object.keys(ANDROID_BRANDS);

/** Every known device as one line ("Samsung Galaxy A54"), for a single search field. */
export function deviceSuggestions(vertical: BusinessVertical | undefined): string[] {
  const android = Object.entries(ANDROID_BRANDS).flatMap(([brand, models]) =>
    models.map((model) => deviceLabel({ device_brand: brand, device_model: model })),
  );
  return vertical === 'APPLE' ? [...APPLE_MODELS, ...android] : [...android, ...APPLE_MODELS];
}

/**
 * Splits what the clerk typed into brand + model. "Samsung A54", "Galaxy A54"
 * and "A54" are all accepted; an unknown device keeps the text as the model.
 */
export function splitDevice(text: string): { brand?: string; model: string } {
  const value = text.replace(/\s+/g, ' ').trim();
  const lower = value.toLowerCase();
  if (/^(apple|iphone|ipad)\b/.test(lower)) {
    return { brand: 'Apple', model: value.replace(/^apple\s+/i, '') };
  }
  const brand = ANDROID_BRAND_NAMES.find((name) => lower.startsWith(`${name.toLowerCase()} `));
  if (brand) {
    const typed = value.slice(brand.length).trim();
    const known = ANDROID_BRANDS[brand].find((model) => ` ${model.toLowerCase()}`.endsWith(` ${typed.toLowerCase()}`));
    return { brand, model: known ?? typed };
  }
  const matches = Object.entries(ANDROID_BRANDS).flatMap(([name, models]) =>
    models
      .filter((model) => model.toLowerCase() === lower || model.toLowerCase().endsWith(` ${lower}`))
      .map((model) => ({ brand: name, model })),
  );
  return matches.length === 1 ? matches[0] : { model: value };
}

/** "Samsung" + "Galaxy A54" → "Samsung Galaxy A54" (no duplicated brand). */
export function deviceLabel(order: { device_brand?: string | null; device_model: string }): string {
  const brand = order.device_brand;
  if (!brand || order.device_model.toLowerCase().startsWith(brand.toLowerCase())) return order.device_model;
  return `${brand} ${order.device_model}`;
}

/**
 * Functional test done with the customer present: every item is OK, FAIL or
 * NA (could not be tested, e.g. the phone does not turn on). Orders created
 * before this checklist stored booleans: true reads as OK, false as unknown.
 */
export type CheckResult = 'OK' | 'FAIL' | 'NA';

export const CHECK_RESULT_LABELS: Record<CheckResult, string> = { OK: 'Funciona', FAIL: 'Falla', NA: 'Sin probar' };

const COMMON_CHECKS = [
  { key: 'pantalla', label: 'Pantalla / imagen' },
  { key: 'tactil', label: 'Táctil' },
  { key: 'camaraTrasera', label: 'Cámara trasera' },
  { key: 'camaraFrontal', label: 'Cámara frontal' },
  { key: 'flash', label: 'Flash / linterna' },
  { key: 'carga', label: 'Carga / pin' },
  { key: 'bateria', label: 'Batería' },
  { key: 'altavoz', label: 'Altavoz' },
  { key: 'auricular', label: 'Auricular (llamada)' },
  { key: 'microfono', label: 'Micrófono' },
  { key: 'senal', label: 'Señal / SIM' },
  { key: 'wifi', label: 'Wi-Fi' },
  { key: 'bluetooth', label: 'Bluetooth' },
  { key: 'botones', label: 'Botones (encendido / volumen)' },
  { key: 'vibracion', label: 'Vibración' },
  { key: 'proximidad', label: 'Sensor de proximidad' },
] as const;

export const ANDROID_CHECKS = [
  ...COMMON_CHECKS,
  { key: 'huella', label: 'Huella' },
  { key: 'nfc', label: 'NFC' },
  { key: 'microsd', label: 'Lector SIM / microSD' },
] as const;

export const APPLE_CHECKS = [
  ...COMMON_CHECKS,
  { key: 'faceId', label: 'Face ID / Touch ID' },
  { key: 'trueTone', label: 'True Tone' },
] as const;

/** Legacy keys of the first Apple checklist, still shown on old orders. */
const LEGACY_CHECKS: Record<string, string> = {
  enciende: 'Enciende',
  camaras: 'Cámaras',
  audio: 'Parlante y micrófono',
  golpes: 'Sin golpes visibles',
  icloud: 'iCloud desvinculado',
};

export function checksFor(vertical: BusinessVertical | undefined): ReadonlyArray<{ key: string; label: string }> {
  return vertical === 'APPLE' ? APPLE_CHECKS : ANDROID_CHECKS;
}

/** Visible damage noted at intake (protects the shop against later claims). */
export const PHYSICAL_CONDITIONS = [
  { key: 'pantallaRota', label: 'Pantalla rota / astillada' },
  { key: 'rayones', label: 'Rayones en pantalla' },
  { key: 'tapaRota', label: 'Tapa trasera rota' },
  { key: 'marcoGolpeado', label: 'Marco golpeado / doblado' },
  { key: 'humedad', label: 'Signos de humedad' },
  { key: 'bateriaHinchada', label: 'Batería hinchada' },
  { key: 'abiertoAntes', label: 'Abierto por otro técnico' },
  { key: 'faltanTornillos', label: 'Faltan tornillos / piezas' },
] as const;

/** What the customer leaves with the phone (quick picks for the accessories field). */
export const ACCESSORY_PICKS = ['Chip', 'MicroSD', 'Funda', 'Vidrio templado', 'Cargador', 'Cable', 'Caja', 'Lápiz'];

export const COMMON_ISSUES: Record<'ANDROID' | 'APPLE', string[]> = {
  ANDROID: [
    'Cambio de módulo (pantalla)',
    'Cambio de batería',
    'Pin de carga / no carga',
    'Tapa trasera',
    'Vidrio de cámara',
    'Cámara',
    'Mojado / baño químico',
    'No enciende',
    'Se reinicia / se tilda',
    'Software / flasheo',
    'Cuenta Google (FRP)',
    'Parlante / micrófono',
    'Botones',
    'Sin señal',
  ],
  APPLE: [
    'Cambio de pantalla',
    'Cambio de batería',
    'No carga / pin de carga',
    'Cámara',
    'Face ID',
    'Tapa trasera',
    'Mojado',
    'No enciende',
    'Parlante / micrófono',
    'Software / restauración',
  ],
};

export function readCheck(value: boolean | string | undefined): CheckResult | null {
  if (value === true || value === 'OK') return 'OK';
  if (value === 'FAIL') return 'FAIL';
  if (value === 'NA') return 'NA';
  return null;
}

/** Every check item present on the order, including legacy ones. */
export function orderChecks(
  vertical: BusinessVertical | undefined,
  checklist: Record<string, boolean | string>,
): Array<{ key: string; label: string; result: CheckResult | null }> {
  const base = checksFor(vertical).map((item) => ({ ...item, result: readCheck(checklist[item.key]) }));
  const legacy = Object.entries(LEGACY_CHECKS)
    .filter(([key]) => key in checklist)
    .map(([key, label]) => ({ key, label, result: readCheck(checklist[key]) }));
  const hasNew = base.some((item) => item.result !== null);
  return hasNew ? [...base, ...legacy] : legacy.length ? legacy : base;
}

export const LOCK_LABELS: Record<LockType, string> = {
  NONE: 'Sin bloqueo',
  PIN: 'PIN',
  PASSWORD: 'Contraseña',
  PATTERN: 'Patrón',
};

export const PRIORITY_LABELS: Record<RepairPriority, string> = { NORMAL: 'Normal', URGENT: 'Urgente' };

export const APPROVAL_LABELS: Record<ApprovalStatus, string> = {
  PENDING: 'Presupuesto sin responder',
  APPROVED: 'Presupuesto aprobado',
  REJECTED: 'Presupuesto rechazado',
};

/** Days a READY order can wait before we flag it as "sin retirar". */
export const PICKUP_WARNING_DAYS = 30;

/** Technician card opened by the QR printed on the device label. */
export function benchUrl(orderId: string): string {
  const origin = typeof window === 'undefined' ? 'https://pampa-erp.com' : window.location.origin;
  return `${origin}/dashboard/repairs/${orderId}/ficha`;
}

export type BenchLevel = 'NOW' | 'SOON' | 'CAN_WAIT' | 'BLOCKED' | 'DONE';

export const BENCH_LEVELS: Record<BenchLevel, { title: string; tone: string }> = {
  NOW: { title: 'Atacar ahora', tone: 'border-destructive/40 bg-destructive-bg text-destructive' },
  SOON: { title: 'Hacer hoy', tone: 'border-warning/40 bg-warning-bg text-warning' },
  CAN_WAIT: { title: 'Puede esperar', tone: 'border-success/30 bg-success-bg text-success' },
  BLOCKED: { title: 'No se puede avanzar', tone: 'border-border bg-muted text-muted-foreground' },
  DONE: { title: 'No hay que tocarlo', tone: 'border-border bg-muted text-muted-foreground' },
};

const DAY_MS = 86_400_000;

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Whole calendar days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string | Date, to: Date = new Date()): number {
  return Math.round((startOfDay(to) - startOfDay(new Date(from))) / DAY_MS);
}

/**
 * Bench triage: tells a technician picking phones off the shelf whether this
 * one should be worked on now, with the reasons behind the call.
 */
/** Every part the repair was waiting for has arrived. */
export function partsArrived(order: Pick<RepairOrder, 'status' | 'repair_part_request'>): boolean {
  const requests = (order.repair_part_request ?? []).filter((request) => request.status !== 'CANCELLED');
  return (
    order.status === 'WAITING_PARTS' &&
    requests.length > 0 &&
    requests.every((request) => request.status === 'ARRIVED')
  );
}

export function benchVerdict(
  order: Pick<
    RepairOrder,
    'status' | 'priority' | 'approval_status' | 'promised_at' | 'received_at' | 'is_warranty' | 'repair_part_request'
  >,
  now: Date = new Date(),
): { level: BenchLevel; reasons: string[] } {
  switch (order.status) {
    case 'DELIVERED':
      return { level: 'DONE', reasons: ['Ya se entregó al cliente.'] };
    case 'CANCELLED':
      return { level: 'DONE', reasons: ['La orden está cancelada.'] };
    case 'READY':
      return { level: 'DONE', reasons: ['Está terminado: va al estante de retiro.'] };
    case 'WAITING_APPROVAL':
      return { level: 'BLOCKED', reasons: ['El cliente todavía no aprobó el presupuesto.'] };
    case 'WAITING_PARTS':
      if (partsArrived(order)) {
        return { level: 'NOW', reasons: ['Llegó el repuesto: ya se puede reparar.'] };
      }
      return {
        level: 'BLOCKED',
        reasons: [
          (order.repair_part_request ?? []).some((request) => request.status === 'ORDERED')
            ? 'Falta el repuesto: ya está pedido al proveedor.'
            : 'Falta el repuesto.',
        ],
      };
  }
  if (order.approval_status === 'REJECTED') {
    return { level: 'SOON', reasons: ['El cliente rechazó el presupuesto: armalo para devolver y pasalo a listo.'] };
  }

  let score = 0;
  const reasons: string[] = [];
  if (order.priority === 'URGENT') {
    score += 3;
    reasons.push('Marcada como urgente.');
  }
  if (order.promised_at) {
    const left = -daysBetween(order.promised_at, now);
    if (left < 0) {
      score += 3;
      reasons.push(`Entrega vencida hace ${-left} ${-left === 1 ? 'día' : 'días'}.`);
    } else if (left === 0) {
      score += 3;
      reasons.push('Se entrega hoy.');
    } else if (left === 1) {
      score += 2;
      reasons.push('Se entrega mañana.');
    } else {
      reasons.push(`Se entrega en ${left} días.`);
    }
  }
  const waited = daysBetween(order.received_at, now);
  if (waited >= 10) {
    score += 2;
    reasons.push(`Lleva ${waited} días en el taller.`);
  } else if (waited >= 5) {
    score += 1;
    reasons.push(`Lleva ${waited} días en el taller.`);
  }
  if (order.status === 'IN_REPAIR') {
    score += 1;
    reasons.push('Ya está empezada: conviene terminarla.');
  } else if (order.approval_status === 'APPROVED') {
    score += 1;
    reasons.push('El cliente ya aprobó el presupuesto.');
  } else if (order.status === 'RECEIVED') {
    reasons.push('Falta diagnosticar.');
  }
  if (order.is_warranty) {
    score += 1;
    reasons.push('Es una garantía: el cliente ya pagó una vez.');
  }

  const level: BenchLevel = score >= 3 ? 'NOW' : score >= 1 ? 'SOON' : 'CAN_WAIT';
  if (!reasons.length) reasons.push('Sin apuro: no tiene fecha ni prioridad.');
  return { level, reasons };
}
