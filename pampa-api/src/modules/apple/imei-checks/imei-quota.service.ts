import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../../database/prisma.service';
import { addOneMonthUtc } from '../../ai/common/ai-period.util';
import { ImeiCheckConfigService } from './imei-check.config';

export type ImeiChargeSource = 'MONTHLY' | 'EXTRA';

export interface ImeiQuotaStatus {
  monthlyIncluded: number;
  usedPeriod: number;
  monthlyRemaining: number;
  extraBalance: number;
  available: number;
  periodEnd: Date;
}

type Tx = Prisma.TransactionClient;

/**
 * Stolen-IMEI verifications per company: first the plan's monthly allowance,
 * then prepaid packs (extra_balance, never expire). One verification = one
 * unit, so a check is charged before calling the provider and refunded if
 * the provider fails. Every change serializes on a per-company advisory lock,
 * the same pattern AiQuotaService uses, so concurrent checks can't overspend.
 */
@Injectable()
export class ImeiQuotaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ImeiCheckConfigService,
  ) {}

  async status(companyId: string): Promise<ImeiQuotaStatus> {
    return this.locked(companyId, async (tx) =>
      toStatus(await this.current(tx, companyId)),
    );
  }

  /** Takes one verification, or throws 402 when the month and the packs are both used up. */
  async charge(companyId: string): Promise<ImeiChargeSource> {
    return this.locked(companyId, async (tx) => {
      const quota = await this.current(tx, companyId);
      if (quota.used_period < quota.monthly_included) {
        await tx.company_imei_quota.update({
          where: { company_id: companyId },
          data: { used_period: { increment: 1 } },
        });
        return 'MONTHLY';
      }
      if (quota.extra_balance > 0) {
        await tx.company_imei_quota.update({
          where: { company_id: companyId },
          data: { extra_balance: { decrement: 1 } },
        });
        return 'EXTRA';
      }
      throw new HttpException(
        'Te quedaste sin verificaciones de IMEI este mes. Contratá un pack prepago; mientras tanto usá ENACOM.',
        HttpStatus.PAYMENT_REQUIRED,
      );
    });
  }

  /** Gives back a verification whose provider call failed. */
  async refund(companyId: string, source: ImeiChargeSource): Promise<void> {
    await this.locked(companyId, async (tx) => {
      const quota = await this.current(tx, companyId);
      await tx.company_imei_quota.update({
        where: { company_id: companyId },
        data:
          source === 'EXTRA'
            ? { extra_balance: { increment: 1 } }
            : { used_period: Math.max(0, quota.used_period - 1) },
      });
    });
  }

  async addPack(
    companyId: string,
    quantity: number,
    note: string | null,
    adminUserId: string,
  ) {
    return this.locked(companyId, async (tx) => {
      await this.current(tx, companyId);
      await tx.imei_pack.create({
        data: {
          company_id: companyId,
          quantity,
          note,
          created_by: adminUserId,
        },
      });
      const quota = await tx.company_imei_quota.update({
        where: { company_id: companyId },
        data: { extra_balance: { increment: quantity } },
      });
      return toStatus(quota);
    });
  }

  async setMonthlyIncluded(companyId: string, monthlyIncluded: number) {
    return this.locked(companyId, async (tx) => {
      await this.current(tx, companyId);
      const quota = await tx.company_imei_quota.update({
        where: { company_id: companyId },
        data: { monthly_included: monthlyIncluded },
      });
      return toStatus(quota);
    });
  }

  /** Reads the quota row, creating it with the default allowance and rolling the period over when due. */
  private async current(tx: Tx, companyId: string) {
    const now = new Date();
    const quota = await tx.company_imei_quota.findUnique({
      where: { company_id: companyId },
    });
    if (!quota) {
      return tx.company_imei_quota.create({
        data: {
          company_id: companyId,
          monthly_included: this.config.defaultMonthlyIncluded,
          period_start: now,
          period_end: addOneMonthUtc(now),
        },
      });
    }
    if (now >= quota.period_end) {
      return tx.company_imei_quota.update({
        where: { company_id: companyId },
        data: {
          used_period: 0,
          period_start: now,
          period_end: addOneMonthUtc(now),
        },
      });
    }
    return quota;
  }

  private locked<T>(
    companyId: string,
    work: (tx: Tx) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('imei_quota'), hashtext(${companyId}))`;
      return work(tx);
    });
  }
}

function toStatus(quota: {
  monthly_included: number;
  used_period: number;
  extra_balance: number;
  period_end: Date;
}): ImeiQuotaStatus {
  const monthlyRemaining = Math.max(
    0,
    quota.monthly_included - quota.used_period,
  );
  return {
    monthlyIncluded: quota.monthly_included,
    usedPeriod: quota.used_period,
    monthlyRemaining,
    extraBalance: quota.extra_balance,
    available: monthlyRemaining + quota.extra_balance,
    periodEnd: quota.period_end,
  };
}
