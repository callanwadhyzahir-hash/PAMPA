import { Prisma } from '@prisma/client';

import { isLowStock } from '../../inventory/stock/low-stock';

/** Window for "best sellers" and for calling a product unsold. */
export const INSIGHTS_PERIOD_DAYS = 30;
const LIST_SIZE = 5;

export const PRODUCT_INSIGHTS = [
  'LOW_STOCK',
  'OUT_OF_STOCK',
  'UNSOLD',
  'BELOW_COST',
] as const;
export type ProductInsight = (typeof PRODUCT_INSIGHTS)[number];

/** One active product of the company with its stock and recent sales. */
export interface ProductInsightRow {
  id: string;
  name: string;
  unit: string;
  imageUrl: string | null;
  tracksStock: boolean;
  salePrice: Prisma.Decimal;
  cost: Prisma.Decimal;
  quantity: Prisma.Decimal;
  minimum: Prisma.Decimal;
  sold: Prisma.Decimal;
  revenue: Prisma.Decimal;
  /** Loaded before the period started: it had time to sell. */
  established: boolean;
  usedInRepairs: boolean;
}

const RULES: Record<ProductInsight, (row: ProductInsightRow) => boolean> = {
  LOW_STOCK: (row) => row.tracksStock && isLowStock(row.quantity, row.minimum),
  OUT_OF_STOCK: (row) => row.tracksStock && row.quantity.lessThanOrEqualTo(0),
  UNSOLD: (row) =>
    row.tracksStock &&
    row.established &&
    !row.usedInRepairs &&
    row.quantity.greaterThan(0) &&
    row.sold.lessThanOrEqualTo(0),
  BELOW_COST: (row) =>
    row.cost.greaterThan(0) && row.salePrice.lessThanOrEqualTo(row.cost),
};

export function matchInsight(
  rows: ProductInsightRow[],
  insight: ProductInsight,
) {
  return rows.filter(RULES[insight]);
}

export function buildProductInsights(
  rows: ProductInsightRow[],
  showCosts: boolean,
) {
  const low = matchInsight(rows, 'LOW_STOCK');
  const out = matchInsight(rows, 'OUT_OF_STOCK');
  const unsold = matchInsight(rows, 'UNSOLD');
  const bySold = (a: ProductInsightRow, b: ProductInsightRow) =>
    b.sold.comparedTo(a.sold);
  const present = (row: ProductInsightRow) => ({
    id: row.id,
    name: row.name,
    unit: row.unit,
    imageUrl: row.imageUrl,
    tracksStock: row.tracksStock,
    stock: row.quantity,
    sold: row.sold,
    ...(showCosts ? { revenue: row.revenue } : {}),
  });
  const stocked = rows.filter(
    (row) => row.tracksStock && row.quantity.greaterThan(0),
  );
  const value = (row: ProductInsightRow, price: Prisma.Decimal) =>
    row.quantity.mul(price);
  const sum = (amounts: Prisma.Decimal[]) =>
    amounts
      .reduce((total, amount) => total.plus(amount), new Prisma.Decimal(0))
      .toDecimalPlaces(2);

  return {
    periodDays: INSIGHTS_PERIOD_DAYS,
    activeProducts: rows.length,
    lowStock: low.length,
    outOfStock: out.length,
    unsold: unsold.length,
    // Owner-only: what the stock cost, what it would sell for, bad prices.
    owner: showCosts
      ? {
          invested: sum(stocked.map((row) => value(row, row.cost))),
          saleValue: sum(stocked.map((row) => value(row, row.salePrice))),
          withoutCost: stocked.filter((row) => row.cost.isZero()).length,
          belowCost: matchInsight(rows, 'BELOW_COST').length,
        }
      : null,
    topSellers: rows
      .filter((row) => row.sold.greaterThan(0))
      .sort(bySold)
      .slice(0, LIST_SIZE)
      .map(present),
    /** They sell and are about to run out (or already did). */
    restock: [...low, ...out]
      .filter((row) => row.sold.greaterThan(0))
      .sort(bySold)
      .slice(0, LIST_SIZE)
      .map(present),
    /** Most money sitting still first. */
    unsoldProducts: unsold
      .sort((a, b) => value(b, b.salePrice).comparedTo(value(a, a.salePrice)))
      .slice(0, LIST_SIZE)
      .map(present),
  };
}
