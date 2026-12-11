import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';

import { PrismaService } from '../../../database/prisma.service';
import type { SecurityContext } from '../../auth/types/security-context';
import { ProductImageMissingFileError } from '../../catalog/products/images/product-image.errors';
import { ProductImageProcessorService } from '../../catalog/products/images/product-image-processor.service';
import { ProductImageStorageService } from '../../catalog/products/images/product-image-storage.service';
import {
  StockRepository,
  type TransactionClient,
} from '../stock/repositories/stock.repository';
import {
  CreateStockReceiptDto,
  StockReceiptItemDto,
} from './dto/stock-receipt.dto';

export interface UploadedReceiptFile {
  mimetype: string;
  buffer: Buffer;
}

const CODE_PREFIX = 'ING-';

const listSelect = {
  id: true,
  code: true,
  status: true,
  document_number: true,
  total_cost: true,
  attachment_pathname: true,
  created_at: true,
  voided_at: true,
  supplier: { select: { id: true, name: true } },
  warehouse: { select: { id: true, code: true, name: true } },
  creator: { select: { id: true, first_name: true, last_name: true } },
  _count: { select: { stock_receipt_item: true } },
} satisfies Prisma.stock_receiptSelect;

const detailSelect = {
  id: true,
  code: true,
  status: true,
  document_number: true,
  notes: true,
  total_cost: true,
  attachment_url: true,
  attachment_pathname: true,
  created_at: true,
  voided_at: true,
  void_reason: true,
  supplier: { select: { id: true, name: true, phone: true } },
  warehouse: { select: { id: true, code: true, name: true } },
  creator: { select: { id: true, first_name: true, last_name: true } },
  voider: { select: { id: true, first_name: true, last_name: true } },
  stock_receipt_item: {
    select: {
      id: true,
      product_id: true,
      variant_id: true,
      product_name: true,
      quantity: true,
      unit_cost: true,
      product: { select: { code: true, barcode: true, unit: true } },
      product_variant: { select: { label: true } },
    },
    orderBy: { product_name: 'asc' },
  },
} satisfies Prisma.stock_receiptSelect;

type ReceiptLine = {
  productId: string;
  variantId?: string;
  quantity: Prisma.Decimal;
  unitCost: Prisma.Decimal | null;
};

@Injectable()
export class StockReceiptsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockRepository,
    private readonly storage: ProductImageStorageService,
    private readonly processor: ProductImageProcessorService,
  ) {}

  async findAll(
    context: SecurityContext,
    filters: { search?: string; supplierId?: string; status?: string } = {},
  ) {
    const search = filters.search?.trim();
    const rows = await this.prisma.stock_receipt.findMany({
      where: {
        company_id: context.companyId,
        ...(filters.supplierId ? { supplier_id: filters.supplierId } : {}),
        ...(filters.status === 'ACTIVE' || filters.status === 'VOIDED'
          ? { status: filters.status }
          : {}),
        ...(search
          ? {
              OR: [
                { code: { contains: search, mode: 'insensitive' } },
                { document_number: { contains: search, mode: 'insensitive' } },
                {
                  supplier: { name: { contains: search, mode: 'insensitive' } },
                },
                {
                  stock_receipt_item: {
                    some: {
                      product_name: { contains: search, mode: 'insensitive' },
                    },
                  },
                },
              ],
            }
          : {}),
      },
      select: listSelect,
      orderBy: { created_at: 'desc' },
      take: 200,
    });
    return rows.map(({ attachment_pathname, _count, ...row }) => ({
      ...row,
      has_attachment: Boolean(attachment_pathname),
      item_count: _count.stock_receipt_item,
    }));
  }

  async findOne(context: SecurityContext, id: string) {
    const receipt = await this.prisma.stock_receipt.findFirst({
      where: { id, company_id: context.companyId },
      select: detailSelect,
    });
    if (!receipt) throw new NotFoundException('Ingreso no encontrado.');
    const { attachment_pathname, stock_receipt_item, ...rest } = receipt;
    return {
      ...rest,
      has_attachment: Boolean(attachment_pathname),
      items: stock_receipt_item,
    };
  }

  async create(context: SecurityContext, input: CreateStockReceiptDto) {
    const receipt = await this.stock.transaction((tx) =>
      this.createInTransaction(tx, context, input),
    );
    return this.findOne(context, receipt.id);
  }

  /** Used by supplier orders too, so receiving an order is one transaction. */
  async createInTransaction(
    tx: TransactionClient,
    context: SecurityContext,
    input: CreateStockReceiptDto & { purchaseOrderId?: string },
  ): Promise<{ id: string; code: string }> {
    const lines = this.mergeLines(input.items);
    const companyId = context.companyId;
    const warehouse = await this.stock.findActiveWarehouse(
      tx,
      companyId,
      input.warehouseId,
    );
    if (!warehouse) throw new NotFoundException('Depósito no encontrado.');

    const supplier = input.supplierId
      ? await tx.supplier.findFirst({
          where: {
            id: input.supplierId,
            company_id: companyId,
            is_active: true,
          },
          select: { id: true, name: true },
        })
      : null;
    if (input.supplierId && !supplier) {
      throw new NotFoundException('Proveedor no encontrado.');
    }

    const products = await tx.product.findMany({
      where: {
        company_id: companyId,
        id: { in: [...new Set(lines.map((line) => line.productId))] },
      },
      select: { id: true, name: true, is_active: true, tracks_stock: true },
    });
    const productById = new Map(
      products.map((product) => [product.id, product]),
    );
    for (const line of lines) {
      const product = productById.get(line.productId);
      if (!product || !product.is_active) {
        throw new NotFoundException(
          'Uno de los productos ya no existe o está inactivo.',
        );
      }
      if (!product.tracks_stock) {
        throw new BadRequestException(
          `"${product.name}" no lleva control de stock, no se puede ingresar.`,
        );
      }
      if (line.variantId) {
        const variant = await this.stock.findActiveVariant(
          tx,
          companyId,
          line.productId,
          line.variantId,
        );
        if (!variant) throw new NotFoundException('Variante no encontrada.');
      }
    }

    const code = await this.nextCode(tx, companyId);
    const observations = [
      `Ingreso ${code}`,
      supplier ? `Proveedor: ${supplier.name}` : null,
      input.documentNumber ? `Remito: ${input.documentNumber}` : null,
    ]
      .filter(Boolean)
      .join(' · ');

    const receipt = await tx.stock_receipt.create({
      data: {
        company_id: companyId,
        code,
        warehouse_id: input.warehouseId,
        supplier_id: supplier?.id ?? null,
        document_number: input.documentNumber ?? null,
        notes: input.notes ?? null,
        total_cost: lines
          .reduce(
            (total, line) =>
              line.unitCost
                ? total.plus(line.unitCost.times(line.quantity))
                : total,
            new Prisma.Decimal(0),
          )
          .toDecimalPlaces(2),
        created_by: context.userId,
        purchase_order_id: input.purchaseOrderId ?? null,
      },
      select: { id: true },
    });

    // Lock positions in a fixed order so concurrent intakes never deadlock.
    const ordered = [...lines].sort((a, b) =>
      `${a.productId}:${a.variantId ?? ''}`.localeCompare(
        `${b.productId}:${b.variantId ?? ''}`,
      ),
    );
    for (const line of ordered) {
      await this.moveStock(tx, context, {
        warehouseId: input.warehouseId,
        productId: line.productId,
        variantId: line.variantId,
        delta: line.quantity,
        movementType: 'PURCHASE',
        origin: 'STOCK_RECEIPT',
        referenceId: receipt.id,
        referenceCode: code,
        observations,
      });
      // "Último costo": the product's cost follows the latest delivery note.
      if (line.unitCost && line.unitCost.greaterThan(0)) {
        await tx.product.update({
          where: { id: line.productId },
          data: { cost: line.unitCost, updated_at: new Date() },
        });
      }
    }

    await tx.stock_receipt_item.createMany({
      data: lines.map((line) => ({
        company_id: companyId,
        stock_receipt_id: receipt.id,
        product_id: line.productId,
        variant_id: line.variantId ?? null,
        product_name: productById.get(line.productId)!.name.slice(0, 200),
        quantity: line.quantity,
        unit_cost: line.unitCost,
      })),
    });
    return { id: receipt.id, code };
  }

  async void(context: SecurityContext, id: string, reason: string) {
    const companyId = context.companyId;
    await this.stock.transaction(async (tx) => {
      const receipt = await tx.stock_receipt.findFirst({
        where: { id, company_id: companyId },
        select: {
          id: true,
          code: true,
          status: true,
          warehouse_id: true,
          stock_receipt_item: {
            select: {
              product_id: true,
              variant_id: true,
              product_name: true,
              quantity: true,
            },
          },
        },
      });
      if (!receipt) throw new NotFoundException('Ingreso no encontrado.');
      if (receipt.status !== 'ACTIVE') {
        throw new ConflictException('Este ingreso ya estaba anulado.');
      }
      const claimed = await tx.stock_receipt.updateMany({
        where: { id, company_id: companyId, status: 'ACTIVE' },
        data: {
          status: 'VOIDED',
          voided_at: new Date(),
          voided_by: context.userId,
          void_reason: reason,
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictException('Este ingreso ya estaba anulado.');
      }

      const items = [...receipt.stock_receipt_item].sort((a, b) =>
        `${a.product_id}:${a.variant_id ?? ''}`.localeCompare(
          `${b.product_id}:${b.variant_id ?? ''}`,
        ),
      );
      for (const item of items) {
        await this.moveStock(tx, context, {
          warehouseId: receipt.warehouse_id,
          productId: item.product_id,
          variantId: item.variant_id ?? undefined,
          delta: item.quantity.negated(),
          movementType: 'ADJUSTMENT_OUT',
          origin: 'STOCK_RECEIPT_VOID',
          referenceId: receipt.id,
          referenceCode: receipt.code,
          observations: `Anulación del ingreso ${receipt.code}: ${reason}`,
          insufficientMessage: `No se puede anular: ya no hay stock suficiente de "${item.product_name}" (se vendió o se movió).`,
        });
      }
    });
    return this.findOne(context, id);
  }

  async uploadAttachment(
    context: SecurityContext,
    id: string,
    file: UploadedReceiptFile | undefined,
  ) {
    if (!file) throw new ProductImageMissingFileError();
    const existing = await this.prisma.stock_receipt.findFirst({
      where: { id, company_id: context.companyId },
      select: { id: true, attachment_pathname: true },
    });
    if (!existing) throw new NotFoundException('Ingreso no encontrado.');

    const processed = await this.processor.process(file);
    const pathname = `receipts/${context.companyId}/${id}/${randomUUID()}.webp`;
    const uploaded = await this.storage.upload(
      pathname,
      processed.buffer,
      processed.contentType,
    );
    await this.prisma.stock_receipt.update({
      where: { id },
      data: {
        attachment_url: uploaded.url,
        attachment_pathname: uploaded.pathname,
      },
    });
    if (
      existing.attachment_pathname &&
      existing.attachment_pathname !== uploaded.pathname
    ) {
      await this.storage.delete(existing.attachment_pathname);
    }
    return { id, has_attachment: true, attachment_url: uploaded.url };
  }

  /** Same product (and variant) twice adds up; the last cost given wins. */
  private mergeLines(items: StockReceiptItemDto[]): ReceiptLine[] {
    const merged = new Map<string, ReceiptLine>();
    for (const item of items) {
      const key = `${item.productId}:${item.variantId ?? ''}`;
      const quantity = new Prisma.Decimal(item.quantity);
      const unitCost =
        item.unitCost === undefined || item.unitCost === null
          ? null
          : new Prisma.Decimal(item.unitCost);
      const current = merged.get(key);
      if (current) {
        current.quantity = current.quantity.plus(quantity);
        if (unitCost) current.unitCost = unitCost;
      } else {
        merged.set(key, {
          productId: item.productId,
          variantId: item.variantId,
          quantity,
          unitCost,
        });
      }
    }
    return [...merged.values()];
  }

  private async nextCode(tx: TransactionClient, companyId: string) {
    const key = `stock_receipt_code:${companyId}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
    const last = await tx.stock_receipt.findFirst({
      where: { company_id: companyId },
      orderBy: { code: 'desc' },
      select: { code: true },
    });
    const lastNumber = last
      ? Number(last.code.slice(CODE_PREFIX.length)) || 0
      : 0;
    return `${CODE_PREFIX}${String(lastNumber + 1).padStart(6, '0')}`;
  }

  private async moveStock(
    tx: TransactionClient,
    context: SecurityContext,
    move: {
      warehouseId: string;
      productId: string;
      variantId?: string;
      delta: Prisma.Decimal;
      movementType: string;
      origin: string;
      referenceId: string;
      referenceCode: string;
      observations: string;
      insufficientMessage?: string;
    },
  ) {
    const variantId = await this.stock.resolveStockVariantId(
      tx,
      context.companyId,
      move.warehouseId,
      move.productId,
      move.variantId,
    );
    await this.stock.lockStock(
      tx,
      context.companyId,
      move.warehouseId,
      move.productId,
      variantId,
    );
    const current = await this.stock.upsertStock(
      tx,
      context.companyId,
      move.warehouseId,
      move.productId,
      variantId,
    );
    const next = current.quantity.plus(move.delta);
    if (next.isNegative()) {
      throw new ConflictException(
        move.insufficientMessage ?? 'Stock insuficiente.',
      );
    }
    await this.stock.updateQuantity(tx, current.id, next);
    await this.stock.createMovement(tx, {
      companyId: context.companyId,
      productId: move.productId,
      variantId,
      warehouseId: move.warehouseId,
      movementType: move.movementType,
      quantity: move.delta.abs(),
      referenceCode: move.referenceCode,
      referenceId: move.referenceId,
      origin: move.origin,
      observations: move.observations,
      actorUserId: context.userId,
    });
  }
}
