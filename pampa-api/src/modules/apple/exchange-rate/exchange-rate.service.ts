import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../../database/prisma.service';
import type { SecurityContext } from '../../auth/types/security-context';

export interface MarketRate {
  source: string;
  name: string;
  buy: number | null;
  sell: number | null;
  updatedAt: string | null;
}

const MARKET_URL = 'https://dolarapi.com/v1/dolares';
const MARKET_SOURCES: Record<string, string> = {
  oficial: 'Oficial',
  blue: 'Blue',
  bolsa: 'MEP',
  contadoconliqui: 'CCL',
  tarjeta: 'Tarjeta',
  cripto: 'Cripto',
};

@Injectable()
export class ExchangeRateService {
  private readonly logger = new Logger(ExchangeRateService.name);

  constructor(private readonly prisma: PrismaService) {}

  async current(context: SecurityContext) {
    const history = await this.prisma.exchange_rate.findMany({
      where: { company_id: context.companyId, currency: 'USD' },
      orderBy: { created_at: 'desc' },
      take: 15,
      select: {
        id: true,
        rate: true,
        source: true,
        created_at: true,
        user: { select: { first_name: true, last_name: true } },
      },
    });
    return { current: history[0] ?? null, history };
  }

  async set(context: SecurityContext, rate: number, source: string) {
    return this.prisma.exchange_rate.create({
      data: {
        company_id: context.companyId,
        currency: 'USD',
        rate: new Prisma.Decimal(rate).toDecimalPlaces(2),
        source,
        created_by: context.userId,
      },
      select: { id: true, rate: true, source: true, created_at: true },
    });
  }

  /** Today's Argentine USD quotes, so the shop can update with one click. */
  async market(): Promise<MarketRate[]> {
    try {
      const response = await fetch(MARKET_URL, {
        signal: AbortSignal.timeout(6000),
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = (await response.json()) as Array<{
        casa?: string;
        compra?: number;
        venta?: number;
        fechaActualizacion?: string;
      }>;
      return body
        .filter((item) => item.casa && MARKET_SOURCES[item.casa])
        .map((item) => ({
          source: item.casa!.toUpperCase(),
          name: MARKET_SOURCES[item.casa!],
          buy: typeof item.compra === 'number' ? item.compra : null,
          sell: typeof item.venta === 'number' ? item.venta : null,
          updatedAt: item.fechaActualizacion ?? null,
        }));
    } catch (error) {
      this.logger.warn(`Market rates unavailable: ${String(error)}`);
      throw new ServiceUnavailableException(
        'No pudimos consultar las cotizaciones del día. Cargala a mano.',
      );
    }
  }
}
