/* eslint-disable @typescript-eslint/require-await -- in-memory Prisma fakes mirror the async client API */
import { HttpException } from '@nestjs/common';

import type { PrismaService } from '../../../database/prisma.service';
import type { ImeiCheckConfigService } from './imei-check.config';
import { ImeiQuotaService } from './imei-quota.service';

interface Row {
  company_id: string;
  monthly_included: number;
  used_period: number;
  extra_balance: number;
  period_start: Date;
  period_end: Date;
}

type Change = number | { increment?: number; decrement?: number };

function apply(current: number, change: Change | undefined): number {
  if (change === undefined) return current;
  if (typeof change === 'number') return change;
  return current + (change.increment ?? 0) - (change.decrement ?? 0);
}

/** In-memory stand-in for the two tables the quota service touches. */
function fakePrisma(initial?: Partial<Row>) {
  let row: Row | null = initial
    ? {
        company_id: 'c1',
        monthly_included: 0,
        used_period: 0,
        extra_balance: 0,
        period_start: new Date(),
        period_end: new Date(Date.now() + 86_400_000),
        ...initial,
      }
    : null;
  const packs: unknown[] = [];
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(0),
    company_imei_quota: {
      findUnique: jest.fn(async () => row),
      create: jest.fn(
        async ({ data }: { data: Row }) =>
          (row = { used_period: 0, extra_balance: 0, ...data }),
      ),
      update: jest.fn(
        async ({ data }: { data: Record<string, Change | Date> }) => {
          const current = row!;
          row = {
            ...current,
            monthly_included: apply(
              current.monthly_included,
              data.monthly_included as Change,
            ),
            used_period: apply(current.used_period, data.used_period as Change),
            extra_balance: apply(
              current.extra_balance,
              data.extra_balance as Change,
            ),
            period_start: (data.period_start as Date) ?? current.period_start,
            period_end: (data.period_end as Date) ?? current.period_end,
          };
          return row;
        },
      ),
    },
    imei_pack: {
      create: jest.fn(async ({ data }: { data: unknown }) => packs.push(data)),
    },
  };
  const prisma = {
    $transaction: (work: (client: typeof tx) => Promise<unknown>) => work(tx),
  } as unknown as PrismaService;
  return {
    prisma,
    packs,
    get row() {
      return row;
    },
  };
}

const config = { defaultMonthlyIncluded: 10 } as ImeiCheckConfigService;

describe('ImeiQuotaService', () => {
  it('creates the quota with the default monthly allowance', async () => {
    const db = fakePrisma();
    const status = await new ImeiQuotaService(db.prisma, config).status('c1');
    expect(status).toMatchObject({
      monthlyIncluded: 10,
      usedPeriod: 0,
      extraBalance: 0,
      available: 10,
    });
  });

  it('uses the monthly allowance before the prepaid packs', async () => {
    const db = fakePrisma({ monthly_included: 1, extra_balance: 2 });
    const service = new ImeiQuotaService(db.prisma, config);
    await expect(service.charge('c1')).resolves.toBe('MONTHLY');
    await expect(service.charge('c1')).resolves.toBe('EXTRA');
    expect(db.row).toMatchObject({ used_period: 1, extra_balance: 1 });
  });

  it('blocks with 402 when month and packs are used up', async () => {
    const db = fakePrisma({
      monthly_included: 1,
      used_period: 1,
      extra_balance: 0,
    });
    const error = await new ImeiQuotaService(db.prisma, config)
      .charge('c1')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(402);
  });

  it('refunds to the same source it was charged from', async () => {
    const db = fakePrisma({
      monthly_included: 5,
      used_period: 3,
      extra_balance: 4,
    });
    const service = new ImeiQuotaService(db.prisma, config);
    await service.refund('c1', 'MONTHLY');
    await service.refund('c1', 'EXTRA');
    expect(db.row).toMatchObject({ used_period: 2, extra_balance: 5 });
  });

  it('resets monthly usage when the period ended but keeps the packs', async () => {
    const db = fakePrisma({
      monthly_included: 10,
      used_period: 10,
      extra_balance: 7,
      period_end: new Date(Date.now() - 1000),
    });
    const status = await new ImeiQuotaService(db.prisma, config).status('c1');
    expect(status).toMatchObject({
      usedPeriod: 0,
      monthlyRemaining: 10,
      extraBalance: 7,
      available: 17,
    });
  });

  it('adds a pack to the extra balance and records it', async () => {
    const db = fakePrisma({ monthly_included: 0, extra_balance: 3 });
    const status = await new ImeiQuotaService(db.prisma, config).addPack(
      'c1',
      50,
      'Pack 50',
      'admin',
    );
    expect(status.extraBalance).toBe(53);
    expect(db.packs).toHaveLength(1);
  });
});
