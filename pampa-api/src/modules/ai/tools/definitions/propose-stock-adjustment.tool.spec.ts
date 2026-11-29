import { Prisma } from '@prisma/client';

import type { ProductsService } from '../../../catalog/products/products.service';
import type { SecurityContext } from '../../../auth/types/security-context';
import type { StockService } from '../../../inventory/stock/stock.service';
import type { WarehousesService } from '../../../inventory/warehouses/warehouses.service';
import {
  AI_REASON_SUFFIX,
  createProposeStockAdjustmentTool,
  type StockAdjustmentProposal,
} from './propose-stock-adjustment.tool';

const context = { companyId: 'company-1', userId: 'user-1' } as SecurityContext;

function product(overrides: Record<string, unknown> = {}) {
  return {
    id: 'p-1',
    code: 'PRUE4',
    barcode: null,
    name: 'Producto prueba 34234',
    unit: 'UNIT',
    tracks_stock: true,
    product_variant: [] as { id: string; label: string }[],
    ...overrides,
  };
}

function setup({
  products = [product()],
  warehouses = [
    { id: 'w-1', name: 'Depósito principal', is_active: true, is_main: true },
  ],
  stock = [] as { quantity: number; variantId?: string }[],
} = {}) {
  const productsService = {
    findAll: jest.fn().mockResolvedValue({ items: products }),
  };
  const warehousesService = {
    findAll: jest.fn().mockResolvedValue(warehouses),
  };
  const stockService = {
    findAll: jest.fn().mockResolvedValue(
      stock.map((row) => ({
        quantity: new Prisma.Decimal(row.quantity),
        product_variant: row.variantId ? { id: row.variantId } : null,
      })),
    ),
  };
  const tool = createProposeStockAdjustmentTool(
    productsService as unknown as ProductsService,
    stockService as unknown as StockService,
    warehousesService as unknown as WarehousesService,
  );
  return { tool, productsService, stockService };
}

async function run(
  tool: ReturnType<typeof setup>['tool'],
  args: Record<string, unknown>,
) {
  return (await tool.handler(args, context)) as {
    proposal?: StockAdjustmentProposal;
    error?: string;
  };
}

describe('propose_stock_adjustment tool', () => {
  it('is read-only and requires stock.adjust', () => {
    const { tool } = setup();
    expect(tool.readOnly).toBe(true);
    expect(tool.permission).toBe('stock.adjust');
  });

  it('proposes an inbound adjustment on the main warehouse without writing anything', async () => {
    const { tool } = setup({ stock: [{ quantity: 0 }] });

    const result = await run(tool, {
      product: 'Producto prueba 34234',
      operation: 'add',
      quantity: 10,
    });

    expect(result.proposal).toEqual(
      expect.objectContaining({
        kind: 'stock_adjustment',
        productId: 'p-1',
        warehouseId: 'w-1',
        currentQuantity: 0,
        movementType: 'ADJUSTMENT_IN',
        quantity: 10,
        resultingQuantity: 10,
      }),
    );
    expect(result.proposal?.reason.endsWith(AI_REASON_SUFFIX)).toBe(true);
  });

  it('turns "set" into the right signed movement', async () => {
    const { tool } = setup({ stock: [{ quantity: 25 }] });

    const result = await run(tool, {
      product: 'PRUE4',
      operation: 'set',
      quantity: 20,
    });

    expect(result.proposal).toEqual(
      expect.objectContaining({
        movementType: 'ADJUSTMENT_OUT',
        quantity: 5,
        resultingQuantity: 20,
      }),
    );
  });

  it('refuses to remove more than the current stock', async () => {
    const { tool } = setup({ stock: [{ quantity: 3 }] });

    const result = await run(tool, {
      product: 'PRUE4',
      operation: 'remove',
      quantity: 5,
    });

    expect(result.error).toBe('INSUFFICIENT_STOCK');
    expect(result.proposal).toBeUndefined();
  });

  it('asks to disambiguate instead of guessing between several products', async () => {
    const { tool } = setup({
      products: [
        product({ id: 'p-1', code: 'A1', name: 'Remera roja' }),
        product({ id: 'p-2', code: 'A2', name: 'Remera azul' }),
      ],
    });

    const result = await run(tool, {
      product: 'remera',
      operation: 'add',
      quantity: 1,
    });

    expect(result.error).toBe('AMBIGUOUS_PRODUCT');
  });

  it('prefers an exact SKU match over partial name matches', async () => {
    const { tool } = setup({
      products: [
        product({ id: 'p-1', code: 'A1', name: 'Remera A1 especial' }),
        product({ id: 'p-2', code: 'A1-B', name: 'Remera A1-B' }),
      ],
    });

    const result = await run(tool, {
      product: 'a1',
      operation: 'add',
      quantity: 1,
    });

    expect(result.proposal?.productId).toBe('p-1');
  });

  it('requires the variant when the product has variants', async () => {
    const { tool } = setup({
      products: [
        product({
          product_variant: [
            { id: 'v-1', label: 'M' },
            { id: 'v-2', label: 'L' },
          ],
        }),
      ],
    });

    const missing = await run(tool, {
      product: 'PRUE4',
      operation: 'add',
      quantity: 1,
    });
    expect(missing.error).toBe('VARIANT_REQUIRED');

    const chosen = await run(tool, {
      product: 'PRUE4',
      variant: 'l',
      operation: 'add',
      quantity: 1,
    });
    expect(chosen.proposal?.variantId).toBe('v-2');
  });

  it('asks for the warehouse when there are several and none is main', async () => {
    const { tool } = setup({
      warehouses: [
        { id: 'w-1', name: 'Centro', is_active: true, is_main: false },
        { id: 'w-2', name: 'Norte', is_active: true, is_main: false },
      ],
    });

    const result = await run(tool, {
      product: 'PRUE4',
      operation: 'add',
      quantity: 1,
    });

    expect(result.error).toBe('WAREHOUSE_REQUIRED');
  });

  it('rejects invalid quantities', async () => {
    const { tool } = setup();

    expect(
      (await run(tool, { product: 'PRUE4', operation: 'add', quantity: -2 }))
        .error,
    ).toBe('INVALID_ARGUMENTS');
    expect(
      (await run(tool, { product: 'PRUE4', operation: 'add', quantity: 0 }))
        .error,
    ).toBe('INVALID_ARGUMENTS');
  });
});
