import { Injectable, Logger, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../../database/prisma.service';
import { ImeiCheckConfigService } from './imei-check.config';
import { ImeiQuotaService } from './imei-quota.service';

/** Provider list price per verification, for the cost estimate shown only to Platform Admin. */
const COST_USD = { blacklist: 0.1, findMy: 0.01 };

@Injectable()
export class ImeiAdminService {
  private readonly logger = new Logger(ImeiAdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ImeiCheckConfigService,
    private readonly quota: ImeiQuotaService,
  ) {}

  async overview() {
    const since = new Date();
    since.setUTCDate(1);
    since.setUTCHours(0, 0, 0, 0);
    const [paid, withFindMy] = await Promise.all([
      this.prisma.imei_check.count({
        where: { created_at: { gte: since }, charged_from: { not: null } },
      }),
      this.prisma.imei_check.count({
        where: {
          created_at: { gte: since },
          charged_from: { not: null },
          icloud_lock: { not: null },
        },
      }),
    ]);
    return {
      configured: this.config.configured,
      monthStart: since,
      paidChecks: paid,
      estimatedCostUsd: Number(
        (paid * COST_USD.blacklist + withFindMy * COST_USD.findMy).toFixed(2),
      ),
      providerBalanceUsd: await this.providerBalance(),
    };
  }

  async company(companyId: string) {
    const exists = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('Empresa no encontrada.');
    const [status, packs] = await Promise.all([
      this.quota.status(companyId),
      this.prisma.imei_pack.findMany({
        where: { company_id: companyId },
        orderBy: { created_at: 'desc' },
        take: 20,
        select: { id: true, quantity: true, note: true, created_at: true },
      }),
    ]);
    return { ...status, packs };
  }

  async setMonthlyIncluded(companyId: string, monthlyIncluded: number) {
    await this.company(companyId);
    return this.quota.setMonthlyIncluded(companyId, monthlyIncluded);
  }

  async addPack(
    companyId: string,
    quantity: number,
    note: string | null,
    adminUserId: string,
  ) {
    await this.company(companyId);
    return this.quota.addPack(companyId, quantity, note, adminUserId);
  }

  /** Remaining prepaid balance on the shared imeicheck.net account (null when unknown). */
  private async providerBalance(): Promise<number | null> {
    if (!this.config.configured) return null;
    try {
      const response = await fetch(`${this.config.baseUrl}/v1/account`, {
        headers: {
          Authorization: this.config.authorizationHeader(),
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) return null;
      const body = (await response.json()) as { balance?: unknown };
      const balance = Number(body.balance);
      return Number.isFinite(balance) ? balance : null;
    } catch (error) {
      this.logger.warn(
        `imeicheck balance request failed: ${(error as Error).message}`,
      );
      return null;
    }
  }
}
