import { Prisma } from '@prisma/client';

import {
  buildProductInsights,
  matchInsight,
  type ProductInsightRow,
} from './product-insights';

const row = (
  id: string,
  over: Partial<Record<keyof ProductInsightRow, unknown>> = {},
) => {
  const values = {
    salePrice: 100,
    cost: 60,
    quantity: 10,
    minimum: 0,
    sold: 0,
    revenue: 0,
    ...over,
  };
  return {
    id,
    name: id,
    unit: 'UNIT',
    imageUrl: null,
    tracksStock: true,
    established: true,
    usedInRepairs: false,
    ...values,
    salePrice: new Prisma.Decimal(values.salePrice as number),
    cost: new Prisma.Decimal(values.cost as number),
    quantity: new Prisma.Decimal(values.quantity as number),
    minimum: new Prisma.Decimal(values.minimum as number),
    sold: new Prisma.Decimal(values.sold as number),
    revenue: new Prisma.Decimal(values.revenue as number),
  } as ProductInsightRow;
};
const ids = (rows: Array<{ id: string }>) => rows.map((item) => item.id);

describe('product insights', () => {
  it('uses the own minimum for low stock, or 3 units without one', () => {
    const rows = [
      row('three', { quantity: 3 }),
      row('four', { quantity: 4 }),
      row('own-minimum', { quantity: 8, minimum: 8 }),
      row('over-own-minimum', { quantity: 2, minimum: 1 }),
      row('empty', { quantity: 0 }),
      row('service', { quantity: 0, tracksStock: false }),
    ];
    expect(ids(matchInsight(rows, 'LOW_STOCK'))).toEqual([
      'three',
      'own-minimum',
    ]);
    expect(ids(matchInsight(rows, 'OUT_OF_STOCK'))).toEqual(['empty']);
  });

  it('only calls unsold what had time to sell and was not used in repairs', () => {
    const rows = [
      row('idle'),
      row('new', { established: false }),
      row('part', { usedInRepairs: true }),
      row('sold', { sold: 1 }),
      row('empty', { quantity: 0 }),
    ];
    expect(ids(matchInsight(rows, 'UNSOLD'))).toEqual(['idle']);
  });

  it('ranks best sellers and what to restock by units sold', () => {
    const insights = buildProductInsights(
      [
        row('a', { sold: 2, quantity: 1 }),
        row('b', { sold: 9 }),
        row('c', { sold: 5, quantity: 0 }),
        row('d', { quantity: 1 }),
      ],
      true,
    );
    expect(ids(insights.topSellers)).toEqual(['b', 'c', 'a']);
    expect(ids(insights.restock)).toEqual(['c', 'a']);
  });

  it('values the stock for the owner and hides money from everyone else', () => {
    const rows = [
      row('a', { quantity: 2, sold: 1, revenue: 100 }),
      row('negative', { quantity: -5 }),
      row('no-cost', { quantity: 1, cost: 0 }),
      row('loss', { quantity: 0, cost: 100 }),
    ];
    expect(buildProductInsights(rows, true).owner).toEqual({
      invested: new Prisma.Decimal(120),
      saleValue: new Prisma.Decimal(300),
      withoutCost: 1,
      belowCost: 1,
    });
    const staff = buildProductInsights(rows, false);
    expect(staff.owner).toBeNull();
    expect(staff.topSellers[0]).not.toHaveProperty('revenue');
  });
});
