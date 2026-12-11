import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../../database/prisma.service';
import type { SecurityContext } from '../../auth/types/security-context';
import { StockReceiptsService } from '../receipts/stock-receipts.service';
import {
  StockRepository,
  type TransactionClient,
} from '../stock/repositories/stock.repository';
import {
  CreatePartRequestDto,
  CreatePurchaseOrderDto,
  ReceivePurchaseOrderDto,
} from './dto/purchase-order.dto';

const CODE_PREFIX = 'PED-';
const OPEN_STATUSES = ['OPEN', 'PARTIAL'];
const CLOSED_REPAIR_STATUSES = ['DELIVERED', 'CANCELLED'];

const orderListSelect = {
  id: true,
  code: true,
  status: true,
  notes: true,
  created_at: true,
  sent_at: true,
  closed_at: true,
  supplier: { select: { id: true, name: true, phone: true } },
  warehouse: { select: { id: true, name: true } },
  creator: { select: { id: true, first_name: true, last_name: true } },
  purchase_order_item: {
    select: { quantity: true, received_quantity: true },
  },
} satisfies Prisma.purchase_orderSelect;

const orderDetailSelect = {
  ...orderListSelect,
  purchase_order_item: {
    orderBy: { description: 'asc' },
    select: {
      id: true,
      product_id: true,
      variant_id: true,
      description: true,
      quantity: true,
      received_quantity: true,
      product: {
        select: { code: true, barcode: true, unit: true, cost: true },
      },
      product_variant: { select: { label: true } },
      repair_part_request: {
        where: { status: { not: 'CANCELLED' } },
        select: {
          id: true,
          status: true,
          repair_order: {
            select: { id: true, order_number: true, customer_name: true },
          },
        },
      },
    },
  },
  stock_receipt: {
    orderBy: { created_at: 'asc' },
    select: { id: true, code: true, status: true, created_at: true },
  },
} satisfies Prisma.purchase_orderSelect;

@Injectable()
export class PurchaseOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockRepository,
    private readonly receipts: StockReceiptsService,
  ) {}

  /**
   * "Para pedir": products at or below their minimum (minus what is already
   * on order) plus parts repairs are waiting for, each with the supplier
   * that delivered that product last.
   */
  async suggestions(context: SecurityContext) {
    const companyId = context.companyId;
    const [stockRows, openItems, requests] = await Promise.all([
      this.prisma.stock.findMany({
        where: {
          company_id: companyId,
          product: { is_active: true, tracks_stock: true },
        },
        select: {
          product_id: true,
          quantity: true,
          minimum_quantity: true,
          maximum_quantity: true,
          product: {
            select: { id: true, code: true, name: true, unit: true },
          },
        },
      }),
      this.prisma.purchase_order_item.findMany({
        where: {
          company_id: companyId,
          product_id: { not: null },
          purchase_order: { status: { in: OPEN_STATUSES } },
        },
        select: { product_id: true, quantity: true, received_quantity: true },
      }),
      this.prisma.repair_part_request.findMany({
        where: {
          company_id: companyId,
          status: 'PENDING',
          repair_order: { status: { notIn: CLOSED_REPAIR_STATUSES } },
        },
        orderBy: { created_at: 'asc' },
        select: {
          id: true,
          description: true,
          quantity: true,
          created_at: true,
          product: { select: { id: true, code: true, name: true } },
          repair_order: {
            select: {
              id: true,
              order_number: true,
              device_brand: true,
              device_model: true,
              status: true,
              priority: true,
            },
          },
        },
      }),
    ]);

    const onOrder = new Map<string, Prisma.Decimal>();
    for (const item of openItems) {
      const pending = Prisma.Decimal.max(
        item.quantity.minus(item.received_quantity),
        0,
      );
      onOrder.set(
        item.product_id!,
        (onOrder.get(item.product_id!) ?? new Prisma.Decimal(0)).plus(pending),
      );
    }

    type Totals = {
      product: (typeof stockRows)[number]['product'];
      quantity: Prisma.Decimal;
      minimum: Prisma.Decimal;
      target: Prisma.Decimal;
    };
    const byProduct = new Map<string, Totals>();
    for (const row of stockRows) {
      const totals = byProduct.get(row.product_id) ?? {
        product: row.product,
        quantity: new Prisma.Decimal(0),
        minimum: new Prisma.Decimal(0),
        target: new Prisma.Decimal(0),
      };
      totals.quantity = totals.quantity.plus(row.quantity);
      totals.minimum = totals.minimum.plus(row.minimum_quantity);
      // Refill up to the maximum, or to twice the minimum when none is set.
      totals.target = totals.target.plus(
        row.maximum_quantity ?? row.minimum_quantity.times(2),
      );
      byProduct.set(row.product_id, totals);
    }

    const lowStock = [...byProduct.values()]
      .filter(
        (totals) =>
          totals.minimum.greaterThan(0) &&
          totals.quantity.lessThanOrEqualTo(totals.minimum),
      )
      .map((totals) => {
        const ordered = onOrder.get(totals.product.id) ?? new Prisma.Decimal(0);
        const suggested = Prisma.Decimal.max(
          totals.target.minus(totals.quantity).minus(ordered).ceil(),
          0,
        );
        return {
          product: totals.product,
          quantity: totals.quantity,
          minimum: totals.minimum,
          on_order: ordered,
          suggested,
        };
      })
      .filter((row) => row.suggested.greaterThan(0))
      .sort((a, b) => a.product.name.localeCompare(b.product.name, 'es'));

    const productIds = [
      ...new Set([
        ...lowStock.map((row) => row.product.id),
        ...requests.flatMap((request) =>
          request.product ? [request.product.id] : [],
        ),
      ]),
    ];
    const lastSupplier = await this.lastSuppliers(companyId, productIds);

    return {
      low_stock: lowStock.map((row) => ({
        ...row,
        supplier: lastSupplier.get(row.product.id) ?? null,
      })),
      part_requests: requests.map((request) => ({
        ...request,
        supplier: request.product
          ? (lastSupplier.get(request.product.id) ?? null)
          : null,
      })),
    };
  }

  async findAll(context: SecurityContext, filters: { status?: string } = {}) {
    const rows = await this.prisma.purchase_order.findMany({
      where: {
        company_id: context.companyId,
        ...(filters.status === 'OPEN'
          ? { status: { in: OPEN_STATUSES } }
          : filters.status
            ? { status: filters.status }
            : {}),
      },
      select: orderListSelect,
      orderBy: { created_at: 'desc' },
      take: 200,
    });
    return rows.map(({ purchase_order_item, ...row }) => ({
      ...row,
      item_count: purchase_order_item.length,
      fully_received_count: purchase_order_item.filter((item) =>
        item.received_quantity.greaterThanOrEqualTo(item.quantity),
      ).length,
    }));
  }

  async findOne(context: SecurityContext, id: string) {
    const order = await this.prisma.purchase_order.findFirst({
      where: { id, company_id: context.companyId },
      select: orderDetailSelect,
    });
    if (!order) throw new NotFoundException('Pedido no encontrado.');
    const { purchase_order_item, stock_receipt, ...rest } = order;
    return { ...rest, items: purchase_order_item, receipts: stock_receipt };
  }

  async create(context: SecurityContext, input: CreatePurchaseOrderDto) {
    const companyId = context.companyId;
    const orderId = await this.stock.transaction(async (tx) => {
      const [supplier, warehouse] = await Promise.all([
        tx.supplier.findFirst({
          where: {
            id: input.supplierId,
            company_id: companyId,
            is_active: true,
          },
          select: { id: true },
        }),
        this.stock.findActiveWarehouse(tx, companyId, input.warehouseId),
      ]);
      if (!supplier) throw new NotFoundException('Proveedor no encontrado.');
      if (!warehouse) throw new NotFoundException('Depósito no encontrado.');

      const productIds = input.items.flatMap((item) =>
        item.productId ? [item.productId] : [],
      );
      const products = await tx.product.findMany({
        where: {
          company_id: companyId,
          id: { in: productIds },
          is_active: true,
          tracks_stock: true,
        },
        select: { id: true, name: true },
      });
      const productById = new Map(
        products.map((product) => [product.id, product]),
      );

      const requestIds = input.items.flatMap(
        (item) => item.partRequestIds ?? [],
      );
      if (new Set(requestIds).size !== requestIds.length) {
        throw new BadRequestException(
          'Un repuesto aparece dos veces en el pedido.',
        );
      }
      const requests = requestIds.length
        ? await tx.repair_part_request.findMany({
            where: { id: { in: requestIds }, company_id: companyId },
            select: { id: true, status: true, description: true },
          })
        : [];
      if (requests.length !== requestIds.length) {
        throw new NotFoundException('Uno de los repuestos ya no existe.');
      }
      const taken = requests.find((request) => request.status !== 'PENDING');
      if (taken) {
        throw new ConflictException(
          `"${taken.description}" ya está pedido o se canceló. Actualizá la lista.`,
        );
      }

      const code = await this.nextCode(tx, companyId);
      const order = await tx.purchase_order.create({
        data: {
          company_id: companyId,
          code,
          supplier_id: supplier.id,
          warehouse_id: input.warehouseId,
          notes: input.notes ?? null,
          created_by: context.userId,
        },
        select: { id: true },
      });

      for (const item of input.items) {
        const product = item.productId ? productById.get(item.productId) : null;
        if (item.productId && !product) {
          throw new NotFoundException(
            'Uno de los productos ya no existe, está inactivo o no lleva stock.',
          );
        }
        if (item.variantId && item.productId) {
          const variant = await this.stock.findActiveVariant(
            tx,
            companyId,
            item.productId,
            item.variantId,
          );
          if (!variant) throw new NotFoundException('Variante no encontrada.');
        }
        const description = (product?.name ?? item.description ?? '').slice(
          0,
          200,
        );
        if (description.length < 2) {
          throw new BadRequestException(
            'Cada renglón necesita un producto o una descripción.',
          );
        }
        const created = await tx.purchase_order_item.create({
          data: {
            company_id: companyId,
            purchase_order_id: order.id,
            product_id: product?.id ?? null,
            variant_id: product ? (item.variantId ?? null) : null,
            description,
            quantity: new Prisma.Decimal(item.quantity),
          },
          select: { id: true },
        });
        if (item.partRequestIds?.length) {
          const claimed = await tx.repair_part_request.updateMany({
            where: {
              id: { in: item.partRequestIds },
              company_id: companyId,
              status: 'PENDING',
            },
            data: { status: 'ORDERED', purchase_order_item_id: created.id },
          });
          if (claimed.count !== item.partRequestIds.length) {
            throw new ConflictException(
              'Otro usuario pidió uno de estos repuestos recién.',
            );
          }
        }
      }
      return order.id;
    });
    return this.findOne(context, orderId);
  }

  /** Remembers that the order went out (the WhatsApp message was opened). */
  async markSent(context: SecurityContext, id: string) {
    const updated = await this.prisma.purchase_order.updateMany({
      where: { id, company_id: context.companyId, sent_at: null },
      data: { sent_at: new Date() },
    });
    if (updated.count === 0) {
      const exists = await this.prisma.purchase_order.count({
        where: { id, company_id: context.companyId },
      });
      if (!exists) throw new NotFoundException('Pedido no encontrado.');
    }
    return this.findOne(context, id);
  }

  async receive(
    context: SecurityContext,
    id: string,
    input: ReceivePurchaseOrderDto,
  ) {
    const companyId = context.companyId;
    const result = await this.stock.transaction(async (tx) => {
      await this.lockOrder(tx, id);
      const order = await tx.purchase_order.findFirst({
        where: { id, company_id: companyId },
        select: {
          id: true,
          status: true,
          warehouse_id: true,
          supplier: { select: { id: true, is_active: true } },
          purchase_order_item: {
            select: {
              id: true,
              product_id: true,
              variant_id: true,
              quantity: true,
              received_quantity: true,
            },
          },
        },
      });
      if (!order) throw new NotFoundException('Pedido no encontrado.');
      if (!OPEN_STATUSES.includes(order.status)) {
        throw new ConflictException('Este pedido ya está cerrado.');
      }

      const itemById = new Map(
        order.purchase_order_item.map((item) => [item.id, item]),
      );
      const arriving = input.items.filter((line) => line.quantity > 0);
      if (arriving.length === 0) {
        throw new BadRequestException(
          'Indicá cuánto llegó de al menos un renglón.',
        );
      }
      for (const line of arriving) {
        if (!itemById.has(line.itemId)) {
          throw new NotFoundException(
            'Uno de los renglones no es de este pedido.',
          );
        }
      }

      const stockLines = arriving.filter(
        (line) => itemById.get(line.itemId)!.product_id,
      );
      let receipt: { id: string; code: string } | null = null;
      if (stockLines.length > 0) {
        receipt = await this.receipts.createInTransaction(tx, context, {
          warehouseId: order.warehouse_id,
          supplierId: order.supplier.is_active ? order.supplier.id : null,
          documentNumber: input.documentNumber ?? null,
          notes: input.notes ?? null,
          purchaseOrderId: order.id,
          items: stockLines.map((line) => {
            const item = itemById.get(line.itemId)!;
            return {
              productId: item.product_id!,
              ...(item.variant_id ? { variantId: item.variant_id } : {}),
              quantity: line.quantity,
              unitCost: line.unitCost ?? null,
            };
          }),
        });
      }

      const now = new Date();
      for (const line of arriving) {
        const item = itemById.get(line.itemId)!;
        const received = item.received_quantity.plus(line.quantity);
        item.received_quantity = received;
        await tx.purchase_order_item.update({
          where: { id: item.id },
          data: { received_quantity: received },
        });
        // Repairs waiting for this line get their part as units arrive.
        const waiting = await tx.repair_part_request.findMany({
          where: { purchase_order_item_id: item.id, status: 'ORDERED' },
          orderBy: { created_at: 'asc' },
          select: { id: true, quantity: true },
        });
        const alreadyArrived = await tx.repair_part_request.aggregate({
          where: { purchase_order_item_id: item.id, status: 'ARRIVED' },
          _sum: { quantity: true },
        });
        let covered = alreadyArrived._sum.quantity ?? new Prisma.Decimal(0);
        const arrivedIds: string[] = [];
        for (const request of waiting) {
          if (covered.plus(request.quantity).greaterThan(received)) break;
          covered = covered.plus(request.quantity);
          arrivedIds.push(request.id);
        }
        if (arrivedIds.length) {
          await tx.repair_part_request.updateMany({
            where: { id: { in: arrivedIds } },
            data: { status: 'ARRIVED', arrived_at: now },
          });
        }
      }

      const complete = order.purchase_order_item.every((item) =>
        item.received_quantity.greaterThanOrEqualTo(item.quantity),
      );
      await tx.purchase_order.update({
        where: { id: order.id },
        data: complete
          ? { status: 'RECEIVED', closed_at: now }
          : { status: 'PARTIAL' },
      });
      return receipt;
    });
    return { order: await this.findOne(context, id), receipt: result };
  }

  async cancel(context: SecurityContext, id: string) {
    const companyId = context.companyId;
    await this.stock.transaction(async (tx) => {
      await this.lockOrder(tx, id);
      const order = await tx.purchase_order.findFirst({
        where: { id, company_id: companyId },
        select: { id: true, status: true },
      });
      if (!order) throw new NotFoundException('Pedido no encontrado.');
      if (!OPEN_STATUSES.includes(order.status)) {
        throw new ConflictException('Este pedido ya está cerrado.');
      }
      await tx.purchase_order.update({
        where: { id },
        data: { status: 'CANCELLED', closed_at: new Date() },
      });
      // Parts that never arrived go back to "para pedir".
      await tx.repair_part_request.updateMany({
        where: {
          company_id: companyId,
          status: 'ORDERED',
          purchase_order_item: { purchase_order_id: id },
        },
        data: { status: 'PENDING', purchase_order_item_id: null },
      });
    });
    return this.findOne(context, id);
  }

  async createPartRequest(
    context: SecurityContext,
    repairOrderId: string,
    input: CreatePartRequestDto,
  ) {
    const companyId = context.companyId;
    const repair = await this.prisma.repair_order.findFirst({
      where: { id: repairOrderId, company_id: companyId },
      select: { id: true, status: true },
    });
    if (!repair)
      throw new NotFoundException('Orden de servicio no encontrada.');
    if (CLOSED_REPAIR_STATUSES.includes(repair.status)) {
      throw new ConflictException('La orden ya está cerrada.');
    }
    const product = input.productId
      ? await this.prisma.product.findFirst({
          where: {
            id: input.productId,
            company_id: companyId,
            is_active: true,
          },
          select: { id: true, name: true },
        })
      : null;
    if (input.productId && !product) {
      throw new NotFoundException('Producto no encontrado.');
    }
    const description = (input.description ?? product?.name ?? '').slice(
      0,
      200,
    );
    if (description.length < 2) {
      throw new BadRequestException('Elegí el repuesto o escribí cuál es.');
    }
    return this.prisma.repair_part_request.create({
      data: {
        company_id: companyId,
        repair_order_id: repair.id,
        product_id: product?.id ?? null,
        description,
        quantity: new Prisma.Decimal(input.quantity ?? 1),
        created_by: context.userId,
      },
      select: partRequestSelect,
    });
  }

  async cancelPartRequest(
    context: SecurityContext,
    repairOrderId: string,
    requestId: string,
  ) {
    const request = await this.prisma.repair_part_request.findFirst({
      where: {
        id: requestId,
        repair_order_id: repairOrderId,
        company_id: context.companyId,
      },
      select: { id: true, status: true },
    });
    if (!request) throw new NotFoundException('Repuesto no encontrado.');
    if (request.status === 'ORDERED') {
      throw new ConflictException(
        'Ya está pedido al proveedor: para sacarlo, cancelá el pedido.',
      );
    }
    if (request.status !== 'PENDING') {
      throw new ConflictException('Este repuesto ya llegó o estaba cancelado.');
    }
    await this.prisma.repair_part_request.update({
      where: { id: request.id },
      data: { status: 'CANCELLED' },
    });
    return { id: request.id, status: 'CANCELLED' };
  }

  private async lastSuppliers(companyId: string, productIds: string[]) {
    const result = new Map<
      string,
      { id: string; name: string; phone: string | null }
    >();
    if (productIds.length === 0) return result;
    const rows = await this.prisma.stock_receipt_item.findMany({
      where: {
        company_id: companyId,
        product_id: { in: productIds },
        stock_receipt: {
          status: 'ACTIVE',
          supplier: { is: { is_active: true } },
        },
      },
      orderBy: { stock_receipt: { created_at: 'desc' } },
      select: {
        product_id: true,
        stock_receipt: {
          select: {
            supplier: { select: { id: true, name: true, phone: true } },
          },
        },
      },
      take: 2000,
    });
    for (const row of rows) {
      const supplier = row.stock_receipt.supplier;
      if (supplier && !result.has(row.product_id))
        result.set(row.product_id, supplier);
    }
    return result;
  }

  private lockOrder(tx: TransactionClient, id: string) {
    const key = `purchase_order:${id}`;
    return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
  }

  private async nextCode(tx: TransactionClient, companyId: string) {
    const key = `purchase_order_code:${companyId}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
    const last = await tx.purchase_order.findFirst({
      where: { company_id: companyId },
      orderBy: { code: 'desc' },
      select: { code: true },
    });
    const lastNumber = last
      ? Number(last.code.slice(CODE_PREFIX.length)) || 0
      : 0;
    return `${CODE_PREFIX}${String(lastNumber + 1).padStart(6, '0')}`;
  }
}

export const partRequestSelect = {
  id: true,
  description: true,
  quantity: true,
  status: true,
  created_at: true,
  arrived_at: true,
  product: { select: { id: true, code: true, name: true } },
  purchase_order_item: {
    select: {
      purchase_order: {
        select: { id: true, code: true, supplier: { select: { name: true } } },
      },
    },
  },
} satisfies Prisma.repair_part_requestSelect;
