import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../../database/prisma.service';
import type { SecurityContext } from '../../auth/types/security-context';
import { isValidImei, normalizeImei } from '../shared/imei';
import { ImeiCheckConfigService } from './imei-check.config';
import { parseImeiCheckResponse } from './imei-check.parser';
import { ImeiQuotaService } from './imei-quota.service';

const PROVIDER = 'imeicheck';
const REQUEST_TIMEOUT_MS = 30_000;
/** Checks usually come back finished; a few stay "waiting"/"processing" for a moment. */
const POLL_INTERVAL_MS = 2_000;
const POLL_ATTEMPTS = 10;
const PENDING_STATUSES = new Set(['waiting', 'processing']);

const CHECK_SELECT = {
  id: true,
  imei: true,
  status: true,
  icloud_lock: true,
  model_name: true,
  charged_from: true,
  raw: true,
  created_at: true,
} satisfies Prisma.imei_checkSelect;

type ProviderCheck = {
  id?: string;
  status?: string;
  properties?: Record<string, unknown>;
} | null;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

@Injectable()
export class ImeiChecksService {
  private readonly logger = new Logger(ImeiChecksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ImeiCheckConfigService,
    private readonly quota: ImeiQuotaService,
  ) {}

  async settings(context: SecurityContext) {
    return {
      configured: this.config.configured,
      findMy: this.config.configured && this.config.findMyServiceId !== null,
      dailyLimit: this.config.dailyLimit,
      quota: await this.quota.status(context.companyId),
    };
  }

  history(context: SecurityContext) {
    return this.prisma.imei_check.findMany({
      where: { company_id: context.companyId },
      orderBy: { created_at: 'desc' },
      take: 30,
      select: CHECK_SELECT,
    });
  }

  async check(context: SecurityContext, rawImei: string, isApple = false) {
    const imei = normalizeImei(rawImei ?? '');
    if (!isValidImei(imei)) {
      throw new BadRequestException(
        'El IMEI no es válido: deben ser 15 dígitos y el último es de control. Revisalo con *#06#.',
      );
    }
    if (!this.config.configured) {
      throw new ServiceUnavailableException(
        'La verificación automática no está activada. Usá la consulta en ENACOM.',
      );
    }
    const withFindMy = isApple && this.config.findMyServiceId !== null;

    const cached = await this.prisma.imei_check.findFirst({
      where: {
        company_id: context.companyId,
        imei,
        status: { not: 'FAILED' },
        created_at: {
          gte: new Date(Date.now() - this.config.cacheHours * 3_600_000),
        },
        ...(withFindMy ? { icloud_lock: { not: null } } : {}),
      },
      orderBy: { created_at: 'desc' },
      select: CHECK_SELECT,
    });
    if (cached) return { ...cached, cached: true };

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const usedToday = await this.prisma.imei_check.count({
      where: { company_id: context.companyId, created_at: { gte: startOfDay } },
    });
    if (usedToday >= this.config.dailyLimit) {
      throw new HttpException(
        `Llegaste al límite de ${this.config.dailyLimit} verificaciones por día. Usá la consulta en ENACOM.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const chargedFrom = await this.quota.charge(context.companyId);
    let blacklist: ProviderCheck;
    try {
      blacklist = await this.runCheck(this.config.serviceId!, imei);
    } catch (error) {
      await this.quota.refund(context.companyId, chargedFrom);
      throw error;
    }
    const findMy = withFindMy
      ? await this.runCheck(this.config.findMyServiceId, imei).catch(
          (error: Error) => {
            this.logger.warn(
              `imeicheck Find My check failed: ${error.message}`,
            );
            return null;
          },
        )
      : null;

    const parsed = parseImeiCheckResponse(blacklist);
    const findMyParsed = findMy ? parseImeiCheckResponse(findMy) : null;
    const raw = { blacklist, findMy } as unknown as Prisma.InputJsonValue;
    // A provider-side failure gives no answer, so the business doesn't pay for it.
    const paid = parsed.status !== 'FAILED';
    if (!paid) await this.quota.refund(context.companyId, chargedFrom);

    const saved = await this.prisma.imei_check.create({
      data: {
        company_id: context.companyId,
        imei,
        provider: PROVIDER,
        service_id: this.config.serviceId!,
        status: parsed.status,
        icloud_lock: findMyParsed?.icloudLock ?? parsed.icloudLock,
        model_name: parsed.modelName ?? findMyParsed?.modelName ?? null,
        charged_from: paid ? chargedFrom : null,
        raw,
        created_by: context.userId,
      },
      select: CHECK_SELECT,
    });
    return {
      ...saved,
      cached: false,
      quota: await this.quota.status(context.companyId),
    };
  }

  /** Creates a check and waits briefly if the provider answers it is still pending. */
  private async runCheck(
    serviceId: number,
    imei: string,
  ): Promise<ProviderCheck> {
    let check = (await this.request('POST', '/v1/checks', {
      serviceId,
      deviceId: imei,
    })) as ProviderCheck;
    for (
      let attempt = 0;
      attempt < POLL_ATTEMPTS &&
      check?.id &&
      PENDING_STATUSES.has(String(check.status));
      attempt += 1
    ) {
      await sleep(POLL_INTERVAL_MS);
      check = (await this.request(
        'GET',
        `/v1/checks/${encodeURIComponent(check.id)}`,
      )) as ProviderCheck;
    }
    return check;
  }

  private async request(
    method: 'GET' | 'POST',
    path: string,
    payload?: unknown,
  ): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(`${this.config.baseUrl}${path}`, {
        method,
        headers: {
          Authorization: this.config.authorizationHeader(),
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Accept-Language': 'es',
        },
        body: payload === undefined ? undefined : JSON.stringify(payload),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.warn(`imeicheck request failed: ${(error as Error).message}`);
      throw new BadGatewayException(
        'El servicio de verificación no respondió. Probá de nuevo o usá ENACOM.',
      );
    }
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      this.logger.warn(
        `imeicheck ${method} ${path} responded ${response.status}`,
      );
      const messages: Record<number, string> = {
        401: 'La clave del servicio de verificación es inválida.',
        402: 'El servicio de verificación no tiene saldo. Cargá crédito en imeicheck.net.',
        403: 'La API de verificación está deshabilitada en el panel de imeicheck.net.',
        422: 'El servicio de verificación rechazó el IMEI.',
        429: 'Demasiadas verificaciones seguidas. Esperá un momento.',
      };
      throw new BadGatewayException(
        messages[response.status] ??
          'El servicio de verificación devolvió un error. Usá ENACOM mientras tanto.',
      );
    }
    return body;
  }
}
