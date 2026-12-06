import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import type { TransactionClient } from '../../inventory/stock/repositories/stock.repository';

export async function currentUsdRate(
  tx: TransactionClient,
  companyId: string,
): Promise<Prisma.Decimal | null> {
  const latest = await tx.exchange_rate.findFirst({
    where: { company_id: companyId, currency: 'USD' },
    orderBy: { created_at: 'desc' },
    select: { rate: true },
  });
  return latest?.rate ?? null;
}

export async function requireUsdRate(
  tx: TransactionClient,
  companyId: string,
): Promise<Prisma.Decimal> {
  const rate = await currentUsdRate(tx, companyId);
  if (!rate) {
    throw new ConflictException(
      'Cargá la cotización del dólar antes de operar con precios en USD.',
    );
  }
  return rate;
}

export function money(value: Prisma.Decimal): Prisma.Decimal {
  return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}
