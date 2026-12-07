import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../../database/prisma.service';
import type { SecurityContext } from '../../auth/types/security-context';
import {
  DEFAULT_WARRANTY_SETTINGS,
  addDays,
  parseWarrantySettings,
  type WarrantySettings,
} from '../shared/warranties';
import { parsePhotos } from '../devices/device-photos.service';

/** Warranties expiring within this many days are flagged "por vencer". */
export const EXPIRING_WINDOW_DAYS = 30;

export const WARRANTY_FILTERS = [
  'ACTIVE',
  'EXPIRING',
  'EXPIRED',
  'VOID',
] as const;
export type WarrantyFilter = (typeof WARRANTY_FILTERS)[number];

const deviceImageSelect = {
  model: true,
  color: true,
  photos: true,
} satisfies Prisma.deviceSelect;

const warrantySelect = {
  id: true,
  warranty_number: true,
  device_id: true,
  sale_id: true,
  client_id: true,
  customer_name: true,
  customer_document: true,
  customer_phone: true,
  customer_email: true,
  device_description: true,
  imei: true,
  serial_number: true,
  condition: true,
  grade: true,
  battery_health: true,
  days: true,
  starts_at: true,
  ends_at: true,
  public_token: true,
  status: true,
  voided_at: true,
  void_reason: true,
  created_at: true,
  sale: { select: { sale_number: true } },
  device: { select: deviceImageSelect },
} satisfies Prisma.device_warrantySelect;

/** Image of the unit on the certificate: first seller photo, else the
 * frontend's catalog image for model + color. Blob pathnames stay private. */
function deviceImage(device: {
  model: string;
  color: string | null;
  photos: Prisma.JsonValue;
}) {
  return {
    model: device.model,
    color: device.color,
    photo_url: parsePhotos(device.photos)[0]?.url ?? null,
  };
}

@Injectable()
export class WarrantiesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    context: SecurityContext,
    filters: {
      status?: string;
      search?: string;
      saleId?: string;
      deviceId?: string;
    },
  ) {
    const now = new Date();
    const where: Prisma.device_warrantyWhereInput = {
      company_id: context.companyId,
    };
    switch (filters.status as WarrantyFilter | undefined) {
      case 'ACTIVE':
        Object.assign(where, { status: 'ACTIVE', ends_at: { gte: now } });
        break;
      case 'EXPIRING':
        Object.assign(where, {
          status: 'ACTIVE',
          ends_at: { gte: now, lte: addDays(now, EXPIRING_WINDOW_DAYS) },
        });
        break;
      case 'EXPIRED':
        Object.assign(where, { status: 'ACTIVE', ends_at: { lt: now } });
        break;
      case 'VOID':
        where.status = 'VOID';
        break;
    }
    if (filters.saleId) where.sale_id = filters.saleId;
    if (filters.deviceId) where.device_id = filters.deviceId;
    const term = filters.search?.trim();
    if (term) {
      const digits = term.replace(/\D/g, '');
      const number = /^(gar-?)?\d{1,12}$/i.test(term)
        ? BigInt(term.replace(/\D/g, ''))
        : undefined;
      where.OR = [
        { customer_name: { contains: term, mode: 'insensitive' } },
        { device_description: { contains: term, mode: 'insensitive' } },
        { serial_number: { equals: term, mode: 'insensitive' } },
        ...(digits.length >= 4 ? [{ imei: { contains: digits } }] : []),
        ...(number !== undefined ? [{ warranty_number: number }] : []),
      ];
    }
    const [warranties, counts] = await Promise.all([
      this.prisma.device_warranty.findMany({
        where,
        orderBy:
          filters.status === 'EXPIRING'
            ? { ends_at: 'asc' }
            : { created_at: 'desc' },
        take: 300,
        // Certificates of one sale/device are listed to be printed: include the terms.
        select: {
          ...warrantySelect,
          terms: Boolean(filters.saleId || filters.deviceId),
        },
      }),
      this.counts(context.companyId, now),
    ]);
    return { warranties: warranties.map((w) => this.present(w, now)), counts };
  }

  async findOne(context: SecurityContext, id: string) {
    const warranty = await this.prisma.device_warranty.findFirst({
      where: { id, company_id: context.companyId },
      select: { ...warrantySelect, terms: true },
    });
    if (!warranty) throw new NotFoundException('Garantía no encontrada.');
    return this.present(warranty, new Date());
  }

  /** Public certificate for the customer (link sent by WhatsApp). */
  async findPublic(token: string) {
    const warranty = await this.prisma.device_warranty.findUnique({
      where: { public_token: token },
      select: {
        warranty_number: true,
        customer_name: true,
        device_description: true,
        imei: true,
        serial_number: true,
        condition: true,
        grade: true,
        battery_health: true,
        days: true,
        starts_at: true,
        ends_at: true,
        terms: true,
        status: true,
        sale: { select: { sale_number: true } },
        device: { select: deviceImageSelect },
        company: {
          select: {
            name: true,
            legal_name: true,
            tax_id: true,
            phone: true,
            email: true,
          },
        },
      },
    });
    if (!warranty) throw new NotFoundException('Garantía no encontrada.');
    const now = new Date();
    return {
      number: warranty.warranty_number.toString(),
      state: this.state(warranty.status, warranty.ends_at, now),
      daysLeft: this.daysLeft(warranty.ends_at, now),
      customerName: warranty.customer_name,
      device: warranty.device_description,
      imei: warranty.imei,
      serialNumber: warranty.serial_number,
      condition: warranty.condition,
      grade: warranty.grade,
      batteryHealth: warranty.battery_health,
      days: warranty.days,
      startsAt: warranty.starts_at,
      endsAt: warranty.ends_at,
      terms: warranty.terms,
      saleNumber: warranty.sale.sale_number.toString(),
      deviceImage: deviceImage(warranty.device),
      shop: {
        name: warranty.company.legal_name || warranty.company.name,
        taxId: warranty.company.tax_id,
        phone: warranty.company.phone,
        email: warranty.company.email,
      },
    };
  }

  async getSettings(
    context: SecurityContext,
  ): Promise<WarrantySettings & { defaults: WarrantySettings }> {
    const company = await this.prisma.company.findUnique({
      where: { id: context.companyId },
      select: { warranty_settings: true },
    });
    return {
      ...parseWarrantySettings(company?.warranty_settings),
      defaults: DEFAULT_WARRANTY_SETTINGS,
    };
  }

  async updateSettings(context: SecurityContext, input: WarrantySettings) {
    const settings = parseWarrantySettings(input);
    await this.prisma.company.update({
      where: { id: context.companyId },
      data: {
        warranty_settings: settings as unknown as Prisma.InputJsonObject,
        updated_at: new Date(),
      },
    });
    return { ...settings, defaults: DEFAULT_WARRANTY_SETTINGS };
  }

  private async counts(companyId: string, now: Date) {
    const base = { company_id: companyId };
    const [active, expiring, expired, voided] = await Promise.all([
      this.prisma.device_warranty.count({
        where: { ...base, status: 'ACTIVE', ends_at: { gte: now } },
      }),
      this.prisma.device_warranty.count({
        where: {
          ...base,
          status: 'ACTIVE',
          ends_at: { gte: now, lte: addDays(now, EXPIRING_WINDOW_DAYS) },
        },
      }),
      this.prisma.device_warranty.count({
        where: { ...base, status: 'ACTIVE', ends_at: { lt: now } },
      }),
      this.prisma.device_warranty.count({ where: { ...base, status: 'VOID' } }),
    ]);
    return {
      ACTIVE: active,
      EXPIRING: expiring,
      EXPIRED: expired,
      VOID: voided,
    };
  }

  private present<
    T extends {
      status: string;
      ends_at: Date;
      device: { model: string; color: string | null; photos: Prisma.JsonValue };
    },
  >(warranty: T, now: Date) {
    return {
      ...warranty,
      device: deviceImage(warranty.device),
      state: this.state(warranty.status, warranty.ends_at, now),
      days_left: this.daysLeft(warranty.ends_at, now),
    };
  }

  private state(
    status: string,
    endsAt: Date,
    now: Date,
  ): 'ACTIVE' | 'EXPIRED' | 'VOID' {
    if (status === 'VOID') return 'VOID';
    return endsAt.getTime() >= now.getTime() ? 'ACTIVE' : 'EXPIRED';
  }

  private daysLeft(endsAt: Date, now: Date) {
    return Math.max(
      0,
      Math.ceil((endsAt.getTime() - now.getTime()) / 86_400_000),
    );
  }
}
