import { AiUnclearAudioError } from '../ai.errors';

export interface RepairIntakeAudio {
  buffer: Buffer;
  mimeType: string;
  /** Length measured by the recorder. Only used for billing if the provider reports none. */
  durationSeconds?: number;
}

export interface RepairIntakeInput {
  audio: RepairIntakeAudio;
  isApple: boolean;
}

const LOCK_TYPES = ['NONE', 'PIN', 'PASSWORD', 'PATTERN'] as const;

/** What the clerk said about one phone. `null` / empty = not mentioned. */
export interface RepairIntakeFields {
  customerName: string | null;
  customerPhone: string | null;
  device: string | null;
  issues: string[];
  powersOn: boolean | null;
  lockType: (typeof LOCK_TYPES)[number] | null;
  lockCode: string | null;
  physical: string[];
  failing: string[];
  accessories: string[];
  estimateAmount: number | null;
  depositAmount: number | null;
  /** YYYY-MM-DD */
  promisedAt: string | null;
  urgent: boolean | null;
  isWarranty: boolean | null;
  imei: string | null;
  deviceColor: string | null;
  technicianName: string | null;
  observations: string | null;
}

export interface RepairIntakeResult {
  transcript: string;
  fields: RepairIntakeFields;
}

/** Model output is untrusted: anything malformed becomes "not mentioned". */
export function parseRepairIntake(raw: string | null): RepairIntakeFields {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw ?? '');
  } catch {
    throw new AiUnclearAudioError();
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new AiUnclearAudioError();
  }
  const data = parsed as Record<string, unknown>;
  const fields: RepairIntakeFields = {
    customerName: text(data.customerName, 150),
    customerPhone: phone(data.customerPhone),
    device: text(data.device, 100),
    issues: list(data.issues),
    powersOn: bool(data.powersOn),
    ...lock(data.lockType, data.lockCode),
    physical: list(data.physical),
    failing: list(data.failing),
    accessories: list(data.accessories),
    estimateAmount: amount(data.estimateAmount),
    depositAmount: amount(data.depositAmount),
    promisedAt: isoDay(data.promisedAt),
    urgent: bool(data.urgent),
    isWarranty: bool(data.isWarranty),
    imei: text(data.imei, 30)?.replace(/\D/g, '') || null,
    deviceColor: text(data.deviceColor, 40),
    technicianName: text(data.technicianName, 100),
    observations: text(data.observations, 500),
  };
  const heardSomething = Object.values(fields).some((value) =>
    Array.isArray(value) ? value.length > 0 : value !== null,
  );
  if (!heardSomething) throw new AiUnclearAudioError();
  return fields;
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  return String(value).replace(/\s+/g, ' ').trim().slice(0, max) || null;
}

function bool(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

function list(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const items = value
    .map((item) => text(item, 120))
    .filter((item): item is string => item !== null);
  return [...new Set(items)].slice(0, 20);
}

function amount(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return Math.round(value * 100) / 100;
}

function phone(value: unknown): string | null {
  const raw = text(value, 50);
  const digits = raw?.replace(/\D/g, '');
  if (!raw || !digits) return null;
  return raw.startsWith('+') ? `+${digits}` : digits;
}

function isoDay(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
    ? value
    : null;
}

function lock(
  type: unknown,
  code: unknown,
): Pick<RepairIntakeFields, 'lockType' | 'lockCode'> {
  const lockType = LOCK_TYPES.find((item) => item === type) ?? null;
  if (!lockType || lockType === 'NONE') return { lockType, lockCode: null };
  const value = text(code, 60);
  if (lockType === 'PIN') {
    return { lockType, lockCode: value?.replace(/\D/g, '') || null };
  }
  if (lockType === 'PATTERN') {
    // Dots 1-9 read row by row; each one can be used once.
    const dots: string[] = value?.match(/[1-9]/g) ?? [];
    const valid = dots.length >= 4 && new Set(dots).size === dots.length;
    return { lockType, lockCode: valid ? dots.join('-') : null };
  }
  return { lockType, lockCode: value };
}
