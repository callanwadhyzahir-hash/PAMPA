import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';

import {
  DEVICE_CONDITIONS,
  deviceLabel,
  type DeviceCondition,
} from './devices';

type Tx = Prisma.TransactionClient;

export const WARRANTY_STATUSES = ['ACTIVE', 'VOID'] as const;
export type WarrantyStatus = (typeof WARRANTY_STATUSES)[number];

export interface WarrantySettings {
  /** Default warranty days for each device condition (0 = no warranty). */
  days: Record<DeviceCondition, number>;
  /** Coverage, exclusions and claim instructions printed on every certificate. */
  terms: string;
}

export const DEFAULT_WARRANTY_TERMS = [
  'QUÉ CUBRE: fallas de funcionamiento de fábrica o no provocadas por el uso (placa, cámaras, parlantes, micrófono, botones, conectividad, Face ID / Touch ID).',
  'QUÉ NO CUBRE: golpes, caídas, humedad o contacto con líquidos, pantallas o vidrios rotos, equipos abiertos o reparados por terceros, daños por cargadores no originales, bloqueos de iCloud o software, y el desgaste normal de la batería.',
  'CÓMO RECLAMAR: acercate al local con este certificado y el equipo con el mismo IMEI / número de serie. El diagnóstico lo hace nuestro servicio técnico y, si corresponde, reparamos o reemplazamos el equipo sin cargo.',
  'Esta garantía no afecta los derechos que te otorga la Ley 24.240 de Defensa del Consumidor.',
].join('\n\n');

export const DEFAULT_WARRANTY_SETTINGS: WarrantySettings = {
  days: { NEW_SEALED: 365, NEW_OPEN: 180, USED: 90, REFURBISHED: 180 },
  terms: DEFAULT_WARRANTY_TERMS,
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Company settings merged over the defaults (missing keys fall back). */
export function parseWarrantySettings(value: unknown): WarrantySettings {
  const raw = (value && typeof value === 'object' ? value : {}) as {
    days?: Partial<Record<string, unknown>>;
    terms?: unknown;
  };
  const days = { ...DEFAULT_WARRANTY_SETTINGS.days };
  for (const condition of DEVICE_CONDITIONS) {
    const candidate = raw.days?.[condition];
    if (
      typeof candidate === 'number' &&
      Number.isInteger(candidate) &&
      candidate >= 0 &&
      candidate <= 3650
    ) {
      days[condition] = candidate;
    }
  }
  const terms =
    typeof raw.terms === 'string' && raw.terms.trim()
      ? raw.terms.trim()
      : DEFAULT_WARRANTY_TERMS;
  return { days, terms };
}

export async function readWarrantySettings(
  tx: Tx,
  companyId: string,
): Promise<WarrantySettings> {
  const company = await tx.company.findUnique({
    where: { id: companyId },
    select: { warranty_settings: true },
  });
  return parseWarrantySettings(company?.warranty_settings);
}

/**
 * Days of warranty for a unit, in priority order: the value chosen at the
 * point of sale, the unit's own value, the company default for its condition.
 */
export function resolveWarrantyDays(
  settings: WarrantySettings,
  condition: string,
  deviceDays: number | null | undefined,
  saleLineDays?: number | null,
): number {
  if (saleLineDays !== null && saleLineDays !== undefined) return saleLineDays;
  if (deviceDays !== null && deviceDays !== undefined) return deviceDays;
  return settings.days[condition as DeviceCondition] ?? 0;
}

export function warrantyNumber(value: bigint | number | string): string {
  return `GAR-${value.toString().padStart(6, '0')}`;
}

/**
 * Issues the certificate of one sold unit. Customer, device and terms are
 * copied so the certificate never changes after it was handed over.
 */
export async function issueDeviceWarranty(
  tx: Tx,
  input: {
    companyId: string;
    userId: string;
    saleId: string;
    clientId: string | null;
    deviceId: string;
    days: number;
    startsAt: Date;
    terms: string;
  },
) {
  const [device, client] = await Promise.all([
    tx.device.findFirstOrThrow({
      where: { id: input.deviceId, company_id: input.companyId },
      select: {
        model: true,
        capacity: true,
        color: true,
        imei: true,
        serial_number: true,
        condition: true,
        grade: true,
        battery_health: true,
      },
    }),
    input.clientId
      ? tx.client.findFirst({
          where: { id: input.clientId, company_id: input.companyId },
          select: {
            first_name: true,
            last_name: true,
            business_name: true,
            tax_id: true,
            phone: true,
            email: true,
          },
        })
      : null,
  ]);
  const customerName = client
    ? client.business_name ||
      [client.first_name, client.last_name].filter(Boolean).join(' ') ||
      'Cliente'
    : 'Consumidor final';
  return tx.device_warranty.create({
    data: {
      company_id: input.companyId,
      device_id: input.deviceId,
      sale_id: input.saleId,
      client_id: input.clientId,
      customer_name: customerName.slice(0, 150),
      customer_document: client?.tax_id ?? null,
      customer_phone: client?.phone ?? null,
      customer_email: client?.email ?? null,
      device_description: deviceLabel(device).slice(0, 200),
      imei: device.imei,
      serial_number: device.serial_number,
      condition: device.condition,
      grade: device.grade,
      battery_health: device.battery_health,
      days: input.days,
      starts_at: input.startsAt,
      ends_at: new Date(input.startsAt.getTime() + input.days * DAY_MS),
      terms: input.terms,
      public_token: randomBytes(18).toString('base64url'),
      created_by: input.userId,
    },
    select: { id: true, warranty_number: true, ends_at: true },
  });
}

/** Voids every active certificate of a sale (the sale was cancelled). */
export function voidSaleWarranties(
  tx: Tx,
  companyId: string,
  saleId: string,
  reason: string,
) {
  return tx.device_warranty.updateMany({
    where: { company_id: companyId, sale_id: saleId, status: 'ACTIVE' },
    data: {
      status: 'VOID',
      voided_at: new Date(),
      void_reason: reason.slice(0, 255),
    },
  });
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}
