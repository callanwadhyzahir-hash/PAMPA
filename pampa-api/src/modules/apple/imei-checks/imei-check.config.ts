import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * imeicheck.net settings, read once at boot. Missing IMEICHECK_API_KEY or
 * IMEICHECK_SERVICE_ID is a normal state: the tool then only offers the
 * manual ENACOM check. The key is kept private and never logged.
 */
@Injectable()
export class ImeiCheckConfigService {
  readonly baseUrl: string;
  readonly serviceId: number | null;
  /** Optional Apple "Find My" service, run only when the operator says the device is an iPhone. */
  readonly findMyServiceId: number | null;
  /** Paid checks a company may run per day, to cap spend from a loop or misuse. */
  readonly dailyLimit: number;
  readonly cacheHours: number;
  /** Verifications included per month for a company that has no quota row yet. Platform Admin can change it per company. */
  readonly defaultMonthlyIncluded: number;
  private readonly apiKey: string | null;

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>('IMEICHECK_API_KEY')?.trim() || null;
    const serviceId = Number(config.get<string>('IMEICHECK_SERVICE_ID'));
    this.serviceId =
      Number.isInteger(serviceId) && serviceId > 0 ? serviceId : null;
    this.baseUrl =
      config.get<string>('IMEICHECK_BASE_URL')?.trim() ||
      'https://api.imeicheck.net';
    this.dailyLimit = Number(config.get<string>('IMEICHECK_DAILY_LIMIT')) || 30;
    this.cacheHours = Number(config.get<string>('IMEICHECK_CACHE_HOURS')) || 24;
    const includedRaw = config
      .get<string>('IMEICHECK_MONTHLY_INCLUDED')
      ?.trim();
    const included = includedRaw ? Number(includedRaw) : NaN;
    this.defaultMonthlyIncluded =
      Number.isInteger(included) && included >= 0 ? included : 10;
  }

  get configured(): boolean {
    return this.apiKey !== null && this.serviceId !== null;
  }

  authorizationHeader(): string {
    return `Bearer ${this.apiKey ?? ''}`;
  }
}
