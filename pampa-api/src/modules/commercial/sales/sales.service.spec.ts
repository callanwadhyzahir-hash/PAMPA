import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import type { SecurityContext } from '../../auth/types/security-context';
import type { StockRepository } from '../../inventory/stock/repositories/stock.repository';
import type { SaleRepository } from './repositories/sale.repository';
import { SalesService } from './sales.service';

const context: SecurityContext = {
  userId: 'user-a',
  companyId: 'company-a',
  branchId: null,
  sessionId: 'session-a',
  tokenVersion: 1,
  email: 'owner@example.com',
  roles: ['OWNER'],
  permissions: [],
  isPlatformAdmin: false,
};

describe('SalesService', () => {
  const tx = {
    product: {
      findFirst: jest
        .fn()
        .mockResolvedValue({ id: 'surcharge', is_active: true }),
    },
  };
  const repository = {
    findAll: jest.fn(),
    findById: jest.fn(),
    findByIdTx: jest.fn(),
    findResources: jest.fn(),
    findProducts: jest.fn(),
    create: jest.fn(),
    confirm: jest.fn(),
    companySnapshot: jest.fn(),
    createInvoice: jest.fn(),
    cancel: jest.fn(),
  };
  const stock = {
    transaction: jest.fn(),
    resolveStockVariantId: jest.fn(
      (
        _tx: unknown,
        _companyId: string,
        _warehouseId: string,
        _productId: string,
        variantId?: string,
      ) => Promise.resolve(variantId),
    ),
    lockStock: jest.fn(),
    upsertStock: jest.fn(),
    updateQuantity: jest.fn(),
    createMovement: jest.fn(),
  };
  const service = new SalesService(
    repository as unknown as SaleRepository,
    stock as unknown as StockRepository,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    stock.transaction.mockImplementation(
      (work: (client: unknown) => Promise<unknown>) => work(tx),
    );
    repository.findResources.mockResolvedValue([
      { id: 'branch-a' },
      { id: 'warehouse-a' },
      { id: 'client-a' },
    ]);
    repository.findProducts.mockReset();
    repository.findProducts.mockResolvedValue([
      {
        id: 'product-a',
        code: 'P-1',
        name: 'Producto',
        sale_price: new Prisma.Decimal(100),
        tax_rate: new Prisma.Decimal(21),
        tracks_stock: true,
      },
    ]);
  });

  it('calculates price, discount and tax only from backend product data', async () => {
    repository.create.mockResolvedValue({ id: 'sale-a' });
    await service.create(context, {
      branchId: 'branch-a',
      warehouseId: 'warehouse-a',
      clientId: 'client-a',
      items: [{ productId: 'product-a', quantity: 2, discountPercent: 10 }],
    });

    expect(repository.create).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        companyId: context.companyId,
        subtotal: new Prisma.Decimal(180),
        discountTotal: new Prisma.Decimal(20),
        taxTotal: new Prisma.Decimal(37.8),
        total: new Prisma.Decimal(217.8),
      }),
    );
  });

  const createWith = async (input: {
    unitPrice?: number;
    quantity?: number;
    surchargePercent?: number;
  }) => {
    repository.create.mockResolvedValue({ id: 'sale-a' });
    await service.create(context, {
      branchId: 'branch-a',
      warehouseId: 'warehouse-a',
      surchargePercent: input.surchargePercent,
      items: [
        {
          productId: 'product-a',
          quantity: input.quantity ?? 1,
          unitPrice: input.unitPrice,
        },
      ],
    });
    const [[, saved]] = repository.create.mock.calls as Array<
      [
        unknown,
        { total: Prisma.Decimal; items: Array<Record<string, unknown>> },
      ]
    >;
    return saved;
  };

  it('charges a lower agreed price exactly and shows it as a discount', async () => {
    const saved = await createWith({ unitPrice: 66.67, quantity: 3 });
    expect(saved.items[0]).toMatchObject({
      unitPrice: new Prisma.Decimal(100),
      discountPercent: new Prisma.Decimal(33.33),
      subtotal: new Prisma.Decimal(200.01),
      manualPrice: true,
    });
  });

  it('uses a higher agreed price without a discount', async () => {
    const saved = await createWith({ unitPrice: 120 });
    expect(saved.items[0]).toMatchObject({
      unitPrice: new Prisma.Decimal(120),
      discountPercent: new Prisma.Decimal(0),
      subtotal: new Prisma.Decimal(120),
    });
  });

  it('adds the card surcharge over the taxed total as its own line', async () => {
    const product = {
      id: 'product-a',
      code: 'P-1',
      name: 'Producto',
      sale_price: new Prisma.Decimal(100),
      tax_rate: new Prisma.Decimal(21),
      tracks_stock: true,
    };
    repository.findProducts.mockResolvedValueOnce([product]);
    repository.findProducts.mockResolvedValueOnce([
      product,
      {
        ...product,
        id: 'surcharge',
        code: 'PAMPA-RECARGO',
        sale_price: new Prisma.Decimal(0),
        tax_rate: new Prisma.Decimal(0),
        tracks_stock: false,
      },
    ]);
    const saved = await createWith({ surchargePercent: 15 });
    expect(saved.items[1]).toMatchObject({
      productName: 'Recargo por tarjeta 15%',
      total: new Prisma.Decimal(18.15),
    });
    expect(saved.total).toEqual(new Prisma.Decimal(139.15));
  });

  it('keeps the agreed price when the draft is confirmed', async () => {
    repository.findByIdTx.mockResolvedValue({
      id: 'sale-a',
      status: 'DRAFT',
      branch_id: 'branch-a',
      warehouse_id: 'warehouse-a',
      client_id: null,
      sale_number: BigInt(1),
      client: null,
      sale_item: [
        {
          id: 'item-a',
          product_id: 'product-a',
          variant_id: null,
          device_id: null,
          warranty_days: null,
          product: { code: 'P-1' },
          quantity: new Prisma.Decimal(3),
          // The list price was 90 when the draft was created.
          unit_price: new Prisma.Decimal(90),
          discount_percent: new Prisma.Decimal(25.92),
          subtotal: new Prisma.Decimal(200.01),
          manual_price: true,
        },
      ],
    });
    stock.upsertStock.mockResolvedValue({
      id: 'stock-a',
      quantity: new Prisma.Decimal(5),
    });
    repository.companySnapshot.mockResolvedValue({ name: 'Empresa' });
    await service.confirm(context, 'sale-a');
    expect(repository.confirm).toHaveBeenCalledWith(
      tx,
      context.companyId,
      'sale-a',
      expect.objectContaining({ subtotal: new Prisma.Decimal(200.01) }),
      [expect.objectContaining({ unitPrice: new Prisma.Decimal(90) })],
    );
  });

  it('blocks creating a sale against a branch owned by another company and never persists it', async () => {
    // findResources runs company-scoped Prisma lookups (WHERE company_id = :companyId);
    // a branch that belongs to another tenant resolves to null exactly like this.
    repository.findResources.mockResolvedValue([
      null,
      { id: 'warehouse-a' },
      { id: 'client-a' },
    ]);
    await expect(
      service.create(context, {
        branchId: 'branch-from-company-b',
        warehouseId: 'warehouse-a',
        clientId: 'client-a',
        items: [{ productId: 'product-a', quantity: 1 }],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('returns 404 when a product belongs to another tenant', async () => {
    repository.findProducts.mockResolvedValue([]);
    await expect(
      service.create(context, {
        branchId: 'branch-a',
        warehouseId: 'warehouse-a',
        items: [{ productId: 'foreign-product', quantity: 1 }],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects products without a positive sale price', async () => {
    repository.findProducts.mockResolvedValue([
      {
        id: 'product-a',
        code: 'P-1',
        name: 'Producto sin precio',
        sale_price: new Prisma.Decimal(0),
        tax_rate: new Prisma.Decimal(21),
        tracks_stock: true,
      },
    ]);

    await expect(
      service.create(context, {
        branchId: 'branch-a',
        warehouseId: 'warehouse-a',
        items: [{ productId: 'product-a', quantity: 1 }],
      }),
    ).rejects.toThrow(
      'Producto sin precio no tiene un precio de venta válido.',
    );
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('rejects a second confirmation without touching stock', async () => {
    repository.findByIdTx.mockResolvedValue({ status: 'CONFIRMED' });
    await expect(service.confirm(context, 'sale-a')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(stock.lockStock).not.toHaveBeenCalled();
  });

  it('rejects confirmation when stock would become negative', async () => {
    repository.findByIdTx.mockResolvedValue({
      id: 'sale-a',
      status: 'DRAFT',
      branch_id: 'branch-a',
      warehouse_id: 'warehouse-a',
      client_id: 'client-a',
      sale_number: BigInt(1),
      client: null,
      sale_item: [
        {
          id: 'item-a',
          product_id: 'product-a',
          quantity: new Prisma.Decimal(2),
          discount_percent: new Prisma.Decimal(0),
        },
      ],
    });
    stock.upsertStock.mockResolvedValue({
      id: 'stock-a',
      quantity: new Prisma.Decimal(1),
    });

    await expect(service.confirm(context, 'sale-a')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(stock.updateQuantity).not.toHaveBeenCalled();
    expect(repository.confirm).not.toHaveBeenCalled();
  });
});
