import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import type { PrismaService } from '../../../database/prisma.service';
import type { SecurityContext } from '../../auth/types/security-context';
import type { ProductImageProcessorService } from '../../catalog/products/images/product-image-processor.service';
import type { ProductImageStorageService } from '../../catalog/products/images/product-image-storage.service';
import type { StockRepository } from '../stock/repositories/stock.repository';
import { StockReceiptsService } from './stock-receipts.service';

const context: SecurityContext = {
  userId: 'user-a',
  companyId: 'company-a',
  branchId: null,
  sessionId: 'session-a',
  tokenVersion: 1,
  email: 'front@example.com',
  roles: ['FRONT_DESK'],
  permissions: ['stock.receive'],
  isPlatformAdmin: false,
};

const PRODUCT_A = '11111111-1111-4111-8111-111111111111';
const PRODUCT_B = '22222222-2222-4222-8222-222222222222';
const WAREHOUSE = '33333333-3333-4333-8333-333333333333';

function setup() {
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(1),
    supplier: { findFirst: jest.fn() },
    product: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: PRODUCT_A,
          name: 'Módulo A10',
          is_active: true,
          tracks_stock: true,
        },
        {
          id: PRODUCT_B,
          name: 'Pin de carga',
          is_active: true,
          tracks_stock: true,
        },
      ]),
      update: jest.fn(),
    },
    stock_receipt: {
      findFirst: jest.fn().mockResolvedValue({ code: 'ING-000041' }),
      create: jest.fn().mockResolvedValue({ id: 'receipt-1' }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    stock_receipt_item: { createMany: jest.fn() },
  };
  const balances = new Map<string, Prisma.Decimal>();
  const stock = {
    transaction: jest.fn((work: (client: unknown) => Promise<unknown>) =>
      work(tx),
    ),
    findActiveWarehouse: jest.fn().mockResolvedValue({ id: WAREHOUSE }),
    findActiveVariant: jest.fn(),
    resolveStockVariantId: jest.fn().mockResolvedValue(undefined),
    lockStock: jest.fn(),
    upsertStock: jest.fn((_tx, _company, _warehouse, productId: string) =>
      Promise.resolve({
        id: `stock-${productId}`,
        quantity: balances.get(productId) ?? new Prisma.Decimal(0),
      }),
    ),
    updateQuantity: jest.fn((_tx, id: string, quantity: Prisma.Decimal) => {
      balances.set(id.replace('stock-', ''), quantity);
      return Promise.resolve({});
    }),
    createMovement: jest.fn(),
  };
  const prisma = {
    stock_receipt: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'receipt-1',
        code: 'ING-000042',
        attachment_pathname: null,
        stock_receipt_item: [],
      }),
    },
  };
  const service = new StockReceiptsService(
    prisma as unknown as PrismaService,
    stock as unknown as StockRepository,
    {} as ProductImageStorageService,
    {} as ProductImageProcessorService,
  );
  return { service, tx, stock, prisma, balances };
}

describe('StockReceiptsService', () => {
  it('adds stock, numbers the intake and keeps the last cost', async () => {
    const { service, tx, stock } = setup();

    await service.create(context, {
      warehouseId: WAREHOUSE,
      documentNumber: 'R-0001-123',
      items: [
        { productId: PRODUCT_A, quantity: 2, unitCost: 15000 },
        { productId: PRODUCT_B, quantity: 5 },
        { productId: PRODUCT_A, quantity: 1, unitCost: 16000 },
      ],
    });

    const [[created]] = tx.stock_receipt.create.mock.calls as [
      [{ data: { code: string; total_cost: Prisma.Decimal } }],
    ];
    expect(created.data.code).toBe('ING-000042');
    // 3 × 16000; the line without cost does not count.
    expect(created.data.total_cost.toNumber()).toBe(48000);
    const movements = stock.createMovement.mock.calls.map(
      ([, data]: [
        unknown,
        { productId: string; quantity: Prisma.Decimal; movementType: string },
      ]) => [data.productId, data.quantity.toNumber(), data.movementType],
    );
    expect(movements).toEqual(
      expect.arrayContaining([
        [PRODUCT_A, 3, 'PURCHASE'],
        [PRODUCT_B, 5, 'PURCHASE'],
      ]),
    );
    expect(tx.product.update).toHaveBeenCalledTimes(1);
    const [[updated]] = tx.product.update.mock.calls as [
      [{ where: { id: string }; data: { cost: Prisma.Decimal } }],
    ];
    expect(updated.where.id).toBe(PRODUCT_A);
    expect(updated.data.cost.toNumber()).toBe(16000);
    const [[items]] = tx.stock_receipt_item.createMany.mock.calls as [
      [{ data: { product_id: string; unit_cost: Prisma.Decimal | null }[] }],
    ];
    expect(
      items.data.find((item) => item.product_id === PRODUCT_B)?.unit_cost,
    ).toBeNull();
  });

  it('rejects products that do not track stock', async () => {
    const { service, tx } = setup();
    tx.product.findMany.mockResolvedValue([
      {
        id: PRODUCT_A,
        name: 'Mano de obra',
        is_active: true,
        tracks_stock: false,
      },
    ]);

    await expect(
      service.create(context, {
        warehouseId: WAREHOUSE,
        items: [{ productId: PRODUCT_A, quantity: 1 }],
      }),
    ).rejects.toThrow('no lleva control de stock');
  });

  it('rejects an unknown supplier', async () => {
    const { service, tx } = setup();
    tx.supplier.findFirst.mockResolvedValue(null);

    await expect(
      service.create(context, {
        warehouseId: WAREHOUSE,
        supplierId: '44444444-4444-4444-8444-444444444444',
        items: [{ productId: PRODUCT_A, quantity: 1 }],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('voids an intake by taking the units back out', async () => {
    const { service, tx, stock, balances } = setup();
    balances.set(PRODUCT_A, new Prisma.Decimal(4));
    tx.stock_receipt.findFirst.mockResolvedValue({
      id: 'receipt-1',
      code: 'ING-000042',
      status: 'ACTIVE',
      warehouse_id: WAREHOUSE,
      stock_receipt_item: [
        {
          product_id: PRODUCT_A,
          variant_id: null,
          product_name: 'Módulo A10',
          quantity: new Prisma.Decimal(3),
        },
      ],
    });

    await service.void(context, 'receipt-1', 'Remito cargado dos veces');

    expect(balances.get(PRODUCT_A)?.toNumber()).toBe(1);
    expect(stock.createMovement).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        movementType: 'ADJUSTMENT_OUT',
        origin: 'STOCK_RECEIPT_VOID',
        referenceId: 'receipt-1',
      }),
    );
  });

  it('refuses to void when the units were already sold', async () => {
    const { service, tx, balances } = setup();
    balances.set(PRODUCT_A, new Prisma.Decimal(1));
    tx.stock_receipt.findFirst.mockResolvedValue({
      id: 'receipt-1',
      code: 'ING-000042',
      status: 'ACTIVE',
      warehouse_id: WAREHOUSE,
      stock_receipt_item: [
        {
          product_id: PRODUCT_A,
          variant_id: null,
          product_name: 'Módulo A10',
          quantity: new Prisma.Decimal(3),
        },
      ],
    });

    await expect(
      service.void(context, 'receipt-1', 'Error de carga'),
    ).rejects.toThrow('ya no hay stock suficiente de "Módulo A10"');
  });

  it('does not void twice', async () => {
    const { service, tx } = setup();
    tx.stock_receipt.findFirst.mockResolvedValue({
      id: 'receipt-1',
      code: 'ING-000042',
      status: 'VOIDED',
      warehouse_id: WAREHOUSE,
      stock_receipt_item: [],
    });

    await expect(
      service.void(context, 'receipt-1', 'Otra vez'),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
