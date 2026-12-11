import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import type { PrismaService } from '../../../database/prisma.service';
import type { SecurityContext } from '../../auth/types/security-context';
import type { StockReceiptsService } from '../receipts/stock-receipts.service';
import type { StockRepository } from '../stock/repositories/stock.repository';
import { PurchaseOrdersService } from './purchase-orders.service';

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

const D = (value: number) => new Prisma.Decimal(value);

function setup() {
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(1),
    purchase_order: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    purchase_order_item: { update: jest.fn() },
    repair_part_request: {
      findMany: jest.fn().mockResolvedValue([]),
      aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: null } }),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
  };
  const prisma = {
    stock: { findMany: jest.fn().mockResolvedValue([]) },
    purchase_order_item: { findMany: jest.fn().mockResolvedValue([]) },
    repair_part_request: { findMany: jest.fn().mockResolvedValue([]) },
    stock_receipt_item: { findMany: jest.fn().mockResolvedValue([]) },
    purchase_order: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'order-1',
        code: 'PED-000001',
        purchase_order_item: [],
        stock_receipt: [],
      }),
    },
  };
  const stock = {
    transaction: jest.fn((work: (client: unknown) => Promise<unknown>) =>
      work(tx),
    ),
  };
  const receipts = {
    createInTransaction: jest
      .fn()
      .mockResolvedValue({ id: 'receipt-1', code: 'ING-000007' }),
  };
  const service = new PurchaseOrdersService(
    prisma as unknown as PrismaService,
    stock as unknown as StockRepository,
    receipts as unknown as StockReceiptsService,
  );
  return { service, tx, prisma, receipts };
}

function openOrder(
  items: {
    id: string;
    product_id: string | null;
    quantity: number;
    received: number;
  }[],
) {
  return {
    id: 'order-1',
    status: 'OPEN',
    warehouse_id: 'warehouse-1',
    supplier: { id: 'supplier-1', is_active: true },
    purchase_order_item: items.map((item) => ({
      id: item.id,
      product_id: item.product_id,
      variant_id: null,
      quantity: D(item.quantity),
      received_quantity: D(item.received),
    })),
  };
}

describe('PurchaseOrdersService', () => {
  it('suggests refilling low stock minus what is already on order', async () => {
    const { service, prisma } = setup();
    prisma.stock.findMany.mockResolvedValue([
      {
        product_id: 'p1',
        quantity: D(1),
        minimum_quantity: D(3),
        maximum_quantity: null,
        product: {
          id: 'p1',
          code: 'MOD-A10',
          name: 'Módulo A10',
          unit: 'UNIT',
        },
      },
      {
        product_id: 'p2',
        quantity: D(10),
        minimum_quantity: D(3),
        maximum_quantity: null,
        product: { id: 'p2', code: 'CAB', name: 'Cable', unit: 'UNIT' },
      },
    ]);
    prisma.purchase_order_item.findMany.mockResolvedValue([
      { product_id: 'p1', quantity: D(2), received_quantity: D(0) },
    ]);
    prisma.stock_receipt_item.findMany.mockResolvedValue([
      {
        product_id: 'p1',
        stock_receipt: { supplier: { id: 's1', name: 'Distri', phone: null } },
      },
    ]);

    const result = await service.suggestions(context);

    expect(result.low_stock).toHaveLength(1);
    // Target 6 (2 × minimum) − 1 in stock − 2 on order = 3.
    expect(result.low_stock[0].suggested.toNumber()).toBe(3);
    expect(result.low_stock[0].supplier?.name).toBe('Distri');
  });

  it('receives part of an order, moves stock and flags the repair part', async () => {
    const { service, tx, receipts } = setup();
    tx.purchase_order.findFirst.mockResolvedValue(
      openOrder([
        { id: 'item-1', product_id: 'p1', quantity: 2, received: 0 },
        { id: 'item-2', product_id: null, quantity: 1, received: 0 },
      ]),
    );
    tx.repair_part_request.findMany.mockImplementation(
      ({ where }: { where: { purchase_order_item_id: string } }) =>
        Promise.resolve(
          where.purchase_order_item_id === 'item-1'
            ? [{ id: 'req-1', quantity: D(1) }]
            : [],
        ),
    );

    const result = await service.receive(context, 'order-1', {
      documentNumber: 'R-1',
      items: [{ itemId: 'item-1', quantity: 1, unitCost: 12000 }],
    });

    expect(receipts.createInTransaction).toHaveBeenCalledWith(
      tx,
      context,
      expect.objectContaining({
        warehouseId: 'warehouse-1',
        supplierId: 'supplier-1',
        purchaseOrderId: 'order-1',
      }),
    );
    expect(tx.repair_part_request.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['req-1'] } },
      data: expect.objectContaining({ status: 'ARRIVED' }) as unknown,
    });
    expect(tx.purchase_order.update).toHaveBeenCalledWith({
      where: { id: 'order-1' },
      data: { status: 'PARTIAL' },
    });
    expect(result.receipt?.code).toBe('ING-000007');
  });

  it('closes the order when everything arrived; free text lines skip stock', async () => {
    const { service, tx, receipts } = setup();
    tx.purchase_order.findFirst.mockResolvedValue(
      openOrder([{ id: 'item-2', product_id: null, quantity: 1, received: 0 }]),
    );

    await service.receive(context, 'order-1', {
      items: [{ itemId: 'item-2', quantity: 1 }],
    });

    expect(receipts.createInTransaction).not.toHaveBeenCalled();
    const [[update]] = tx.purchase_order.update.mock.calls as [
      [{ data: { status: string } }],
    ];
    expect(update.data.status).toBe('RECEIVED');
  });

  it('refuses to receive a closed order', async () => {
    const { service, tx } = setup();
    tx.purchase_order.findFirst.mockResolvedValue({
      ...openOrder([]),
      status: 'RECEIVED',
    });

    await expect(
      service.receive(context, 'order-1', {
        items: [{ itemId: 'item-1', quantity: 1 }],
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('cancelling an order puts its repair parts back on the list', async () => {
    const { service, tx } = setup();
    tx.purchase_order.findFirst.mockResolvedValue({
      id: 'order-1',
      status: 'OPEN',
    });

    await service.cancel(context, 'order-1');

    expect(tx.repair_part_request.updateMany).toHaveBeenCalledWith({
      where: {
        company_id: 'company-a',
        status: 'ORDERED',
        purchase_order_item: { purchase_order_id: 'order-1' },
      },
      data: { status: 'PENDING', purchase_order_item_id: null },
    });
  });
});
