import { Prisma } from '@prisma/client';

/**
 * Units at which a product without its own minimum counts as low on stock.
 * Shops rarely fill in minimums, and without a default nothing ever warns.
 */
export const DEFAULT_LOW_STOCK_UNITS = 3;

/** Some stock left, but at or below the minimum (its own or the default). */
export function isLowStock(quantity: Prisma.Decimal, minimum: Prisma.Decimal) {
  return (
    quantity.greaterThan(0) &&
    quantity.lessThanOrEqualTo(
      minimum.greaterThan(0) ? minimum : DEFAULT_LOW_STOCK_UNITS,
    )
  );
}
