import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { lastValueFrom, of } from 'rxjs';

import {
  CostVisibilityInterceptor,
  stripCostFields,
} from './cost-visibility.interceptor';

function run(user: unknown, body: unknown) {
  const context = {
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
  const next: CallHandler = { handle: () => of(body) };
  return lastValueFrom(
    new CostVisibilityInterceptor().intercept(context, next),
  );
}

const repair = {
  id: 'r1',
  estimate_amount: new Prisma.Decimal(100),
  parts_cost: new Prisma.Decimal(40),
  profit: new Prisma.Decimal(60),
  repair_order_part: [
    { id: 'p1', product_name: 'Pantalla', unit_cost: new Prisma.Decimal(40) },
  ],
  received_at: new Date('2026-12-01T00:00:00Z'),
};

describe('CostVisibilityInterceptor', () => {
  it('strips nested cost and profit fields for users without costs.read', async () => {
    const result = (await run(
      { permissions: ['apple.repairs.read'], isPlatformAdmin: false },
      repair,
    )) as Record<string, unknown>;
    expect(result).not.toHaveProperty('parts_cost');
    expect(result).not.toHaveProperty('profit');
    expect(result.repair_order_part).toEqual([
      { id: 'p1', product_name: 'Pantalla' },
    ]);
    expect(result.estimate_amount).toBeInstanceOf(Prisma.Decimal);
    expect(result.received_at).toBeInstanceOf(Date);
  });

  it('keeps everything for holders of costs.read', async () => {
    const result = await run(
      { permissions: ['costs.read'], isPlatformAdmin: false },
      repair,
    );
    expect(result).toBe(repair);
  });

  it('strips costs from anonymous responses', async () => {
    const result = await run(undefined, {
      items: [{ name: 'Funda', cost: 10, sale_price: 20 }],
    });
    expect(result).toEqual({ items: [{ name: 'Funda', sale_price: 20 }] });
  });

  it('leaves non-cost keys such as shipping_cost alone', () => {
    expect(stripCostFields({ shipping_cost: 5, costUsd: 1 })).toEqual({
      shipping_cost: 5,
    });
  });
});
