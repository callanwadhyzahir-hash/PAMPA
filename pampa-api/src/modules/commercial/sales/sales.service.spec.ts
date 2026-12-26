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
    $executeRaw: jest.fn(),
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
    lockSale: jest.fn(),
    replaceItems: jest.fn(),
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
    quantityTakenBySale: jest.fn(),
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

  describe('wholesale', () => {
    const unlisted = {
      id: 'unlisted',
      code: 'PAMPA-SIN-CARGAR',
      name: 'Producto sin cargar',
      sale_price: new Prisma.Decimal(0),
      tax_rate: new Prisma.Decimal(0),
      tracks_stock: false,
    };
    const listed = {
      id: 'product-a',
      code: 'P-1',
      name: 'Producto',
      sale_price: new Prisma.Decimal(100),
      tax_rate: new Prisma.Decimal(0),
      tracks_stock: true,
    };
    const input = {
      branchId: 'branch-a',
      warehouseId: 'warehouse-a',
      clientId: 'client-a',
      items: [
        { productId: 'product-a', quantity: 2, unitPrice: 80 },
        { customName: ' Funda  roja ', quantity: 3, unitPrice: 50 },
        { customName: 'Funda azul', quantity: 1, unitPrice: 40 },
      ] as never[],
    };

    beforeEach(() => {
      tx.product.findFirst.mockResolvedValueOnce({
        id: 'unlisted',
        is_active: true,
      });
      repository.findProducts.mockResolvedValue([listed, unlisted]);
      repository.companySnapshot.mockResolvedValue({ name: 'Empresa' });
      // The draft is read back as the database would return it.
      repository.create.mockImplementation(
        (
          _tx: unknown,
          data: { items: Array<Record<string, unknown>>; total: unknown },
        ) => {
          repository.findByIdTx.mockResolvedValue({
            id: 'sale-a',
            status: 'DRAFT',
            branch_id: 'branch-a',
            warehouse_id: 'warehouse-a',
            client_id: 'client-a',
            sale_number: BigInt(1),
            client: null,
            sale_item: data.items.map((item, index) => ({
              id: `item-${index}`,
              product_id: item.productId,
              variant_id: null,
              device_id: null,
              warranty_days: null,
              product_name: item.productName,
              product_code: item.productCode,
              product: { code: item.productCode },
              quantity: item.quantity,
              unit_price: item.unitPrice,
              discount_percent: item.discountPercent,
              subtotal: item.subtotal,
              manual_price: item.manualPrice,
            })),
          });
          return Promise.resolve({ id: 'sale-a' });
        },
      );
    });

    afterEach(() => {
      tx.product.findFirst.mockReset();
      tx.product.findFirst.mockResolvedValue({
        id: 'surcharge',
        is_active: true,
      });
      repository.create.mockReset();
      repository.findByIdTx.mockReset();
    });

    it('takes stock only for loaded products and charges the rest by hand', async () => {
      stock.upsertStock.mockResolvedValue({
        id: 'stock-a',
        quantity: new Prisma.Decimal(5),
      });
      await service.createWholesale(context, input);

      expect(repository.create).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({ isWholesale: true, clientId: 'client-a' }),
      );
      expect(stock.updateQuantity).toHaveBeenCalledTimes(1);
      expect(stock.updateQuantity).toHaveBeenCalledWith(
        tx,
        'stock-a',
        new Prisma.Decimal(3),
      );
      expect(repository.confirm).toHaveBeenCalledWith(
        tx,
        context.companyId,
        'sale-a',
        expect.objectContaining({ total: new Prisma.Decimal(350) }),
        [
          expect.objectContaining({ productName: 'Producto' }),
          expect.objectContaining({ productName: 'Funda roja' }),
          expect.objectContaining({ productName: 'Funda azul' }),
        ],
      );
      // The debt shows on the client right away, not after the first payment.
      expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('does not confirm without enough stock', async () => {
      stock.upsertStock.mockResolvedValue({
        id: 'stock-a',
        quantity: new Prisma.Decimal(1),
      });
      await expect(service.createWholesale(context, input)).rejects.toThrow(
        'Stock insuficiente para Producto.',
      );
      expect(repository.confirm).not.toHaveBeenCalled();
    });

    describe('changing an unpaid order', () => {
      const order = (over: Record<string, unknown> = {}) => ({
        id: 'sale-a',
        status: 'CONFIRMED',
        is_wholesale: true,
        warehouse_id: 'warehouse-a',
        client_id: 'client-a',
        sale_number: BigInt(1),
        invoice: { fiscal_status: 'NOT_REQUESTED' },
        payment: [],
        sale_item: [
          {
            product_id: 'product-a',
            variant_id: null,
            product_name: 'Producto',
            quantity: new Prisma.Decimal(2),
            product: { tracks_stock: true },
          },
        ],
        ...over,
      });
      const change = (quantity: number) => ({
        items: [
          { productId: 'product-a', quantity, unitPrice: 80, resalePrice: 120 },
          { customName: 'Funda', quantity: 1, unitPrice: 50 },
        ] as never[],
      });

      beforeEach(() => {
        stock.upsertStock.mockResolvedValue({
          id: 'stock-a',
          quantity: new Prisma.Decimal(3),
        });
      });

      it.each([
        [5, 0, 'SALE', 3],
        [1, 4, 'SALE_CANCEL', 1],
      ])(
        'moves only the difference when 2 units become %i',
        async (quantity, left, movementType, moved) => {
          repository.findByIdTx.mockResolvedValue(order());
          await service.updateWholesale(context, 'sale-a', change(quantity));
          expect(stock.updateQuantity).toHaveBeenCalledWith(
            tx,
            'stock-a',
            new Prisma.Decimal(left),
          );
          expect(stock.createMovement).toHaveBeenCalledWith(
            tx,
            expect.objectContaining({
              movementType,
              quantity: new Prisma.Decimal(moved),
            }),
          );
          expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
        },
      );

      it('leaves stock alone when only prices or unloaded goods change', async () => {
        repository.findByIdTx.mockResolvedValue(order());
        await service.updateWholesale(context, 'sale-a', change(2));
        expect(stock.updateQuantity).not.toHaveBeenCalled();
        const [[, saved]] = repository.replaceItems.mock.calls as Array<
          [unknown, { items: unknown[]; status: string }]
        >;
        expect(saved.status).toBe('CONFIRMED');
        expect(saved.items[0]).toMatchObject({
          resalePrice: new Prisma.Decimal(120),
        });
      });

      it.each([
        ['already paid', { status: 'PAID' }],
        ['not wholesale', { is_wholesale: false }],
        ['fiscally invoiced', { invoice: { fiscal_status: 'APPROVED' } }],
        [
          'worth less than what was paid',
          {
            status: 'PARTIALLY_PAID',
            payment: [{ status: 'COMPLETED', total: new Prisma.Decimal(1000) }],
          },
        ],
      ])('refuses an order %s', async (_name, over) => {
        repository.findByIdTx.mockResolvedValue(order(over));
        await expect(
          service.updateWholesale(context, 'sale-a', change(3)),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(stock.updateQuantity).not.toHaveBeenCalled();
        expect(repository.replaceItems).not.toHaveBeenCalled();
      });
    });

    it('needs a client to charge later', () => {
      expect(() =>
        service.createWholesale(context, { ...input, clientId: undefined }),
      ).toThrow('Elegí el cliente');
      expect(repository.create).not.toHaveBeenCalled();
    });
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

  describe('phone cases without stock', () => {
    const phoneCase = {
      id: 'case-a',
      code: 'FUNDA-IP16',
      name: 'Funda iPhone 16',
      sale_price: new Prisma.Decimal(15000),
      tax_rate: new Prisma.Decimal(0),
      tracks_stock: true,
      product_category: { name: 'Fundas' },
    };
    const sale = {
      id: 'sale-a',
      status: 'DRAFT',
      is_wholesale: false,
      branch_id: 'branch-a',
      warehouse_id: 'warehouse-a',
      client_id: null,
      sale_number: BigInt(1),
      client: null,
      payment: [],
      sale_item: [
        {
          id: 'item-a',
          product_id: 'case-a',
          variant_id: null,
          device_id: null,
          product: { code: 'FUNDA-IP16', tracks_stock: true },
          quantity: new Prisma.Decimal(3),
          discount_percent: new Prisma.Decimal(0),
        },
      ],
    };

    beforeEach(() => {
      repository.findProducts.mockResolvedValue([phoneCase]);
      repository.companySnapshot.mockResolvedValue({ name: 'Empresa' });
      repository.findByIdTx.mockResolvedValue(sale);
    });

    const withStock = (quantity: number) =>
      stock.upsertStock.mockResolvedValue({
        id: 'stock-a',
        quantity: new Prisma.Decimal(quantity),
      });

    it('charges all units and takes only the ones in stock', async () => {
      withStock(1);
      await service.confirm(context, 'sale-a');
      expect(stock.updateQuantity).toHaveBeenCalledWith(
        tx,
        'stock-a',
        new Prisma.Decimal(0),
      );
      expect(stock.createMovement).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({ quantity: new Prisma.Decimal(1) }),
      );
      expect(repository.confirm).toHaveBeenCalledWith(
        tx,
        context.companyId,
        'sale-a',
        expect.objectContaining({ total: new Prisma.Decimal(45000) }),
        expect.anything(),
      );
    });

    it('charges a case with no stock at all without moving anything', async () => {
      withStock(0);
      await service.confirm(context, 'sale-a');
      expect(stock.createMovement).not.toHaveBeenCalled();
      expect(repository.confirm).toHaveBeenCalled();
    });

    it('keeps requiring stock in wholesale sales', async () => {
      withStock(1);
      repository.findByIdTx.mockResolvedValue({ ...sale, is_wholesale: true });
      await expect(service.confirm(context, 'sale-a')).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });
});
