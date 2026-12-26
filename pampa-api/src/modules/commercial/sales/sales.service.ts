import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import type { SecurityContext } from '../../auth/types/security-context';
import {
  currentUsdRate,
  money,
  requireUsdRate,
} from '../../apple/shared/exchange-rate';
import {
  SELLABLE_STATUSES,
  deviceCode,
  deviceLabel,
  type DeviceStatus,
} from '../../apple/shared/devices';
import {
  ensureInternalProduct,
  isInternalProductCode,
} from '../../apple/shared/internal-products';
import {
  issueDeviceWarranty,
  readWarrantySettings,
  resolveWarrantyDays,
  voidSaleWarranties,
} from '../../apple/shared/warranties';
import { isPhoneCase } from '../../catalog/products/product-search';
import { StockRepository } from '../../inventory/stock/repositories/stock.repository';
import { recalculateClientBalance } from '../shared/client-balance';
import { CancelSaleDto } from './dto/cancel-sale.dto';
import { CreateSaleDto, SaleItemInputDto } from './dto/create-sale.dto';
import { UpdateWholesaleDto } from './dto/update-wholesale.dto';
import { SaleRepository } from './repositories/sale.repository';

/**
 * A sale line as the service handles it. The price/name/code overrides are
 * internal only (repair charges, re-confirming device lines): the HTTP DTO
 * never exposes them and the global ValidationPipe rejects unknown fields.
 */
export type SaleLineInput = SaleItemInputDto & {
  unitPriceOverride?: Prisma.Decimal;
  nameOverride?: string;
  codeOverride?: string;
  /** Re-confirming a hand-priced line: its net amount is kept as agreed. */
  agreedSubtotal?: Prisma.Decimal;
};

export type SaleInput = Omit<CreateSaleDto, 'items'> & {
  items: SaleLineInput[];
  isWholesale?: boolean;
};

interface SaleDevice {
  id: string;
  model: string;
  capacity: string | null;
  color: string | null;
  condition: string;
  grade: string | null;
  imei: string | null;
  serial_number: string | null;
  status: string;
  price_usd: Prisma.Decimal;
  wholesale_price_usd: Prisma.Decimal | null;
}

@Injectable()
export class SalesService {
  constructor(
    private readonly repository: SaleRepository,
    private readonly stockRepository: StockRepository,
  ) {}

  findAll(
    context: SecurityContext,
    filters?: {
      status?: string;
      branchId?: string;
      clientId?: string;
      wholesale?: boolean;
      pending?: boolean;
      limit?: number;
    },
  ) {
    return this.repository.findAll(context.companyId, filters);
  }

  async findOne(context: SecurityContext, id: string) {
    const sale = await this.repository.findById(context.companyId, id);
    if (!sale) throw new NotFoundException('Venta no encontrada.');
    return sale;
  }

  create(context: SecurityContext, input: CreateSaleDto) {
    return this.stockRepository.transaction((tx) =>
      this.createTx(tx, context, input),
    );
  }

  /**
   * Wholesale sale: goods leave now and are usually paid later, so the client
   * is mandatory. Created and confirmed in one transaction: without enough
   * stock nothing is saved and the seller can fix the same form.
   */
  createWholesale(context: SecurityContext, input: CreateSaleDto) {
    if (!input.clientId) {
      throw new BadRequestException(
        'Elegí el cliente: la venta mayorista queda a su cuenta.',
      );
    }
    return this.stockRepository.transaction(async (tx) => {
      const draft = await this.createTx(tx, context, {
        ...input,
        isWholesale: true,
      });
      return this.confirmTx(tx, context, draft.id);
    });
  }

  /**
   * Wholesale orders keep changing until they are paid: goods are added,
   * removed or repriced. Only the difference moves stock.
   */
  updateWholesale(
    context: SecurityContext,
    id: string,
    input: UpdateWholesaleDto,
  ) {
    return this.stockRepository.transaction(async (tx) => {
      await this.repository.lockSale(tx, context.companyId, id);
      const sale = await this.repository.findByIdTx(tx, context.companyId, id);
      if (!sale) throw new NotFoundException('Venta no encontrada.');
      if (
        !sale.is_wholesale ||
        !['CONFIRMED', 'PARTIALLY_PAID'].includes(sale.status)
      ) {
        throw new ConflictException(
          'Solo se modifican ventas mayoristas que todavía no están cobradas.',
        );
      }
      if (
        sale.invoice &&
        ['PENDING', 'APPROVED'].includes(sale.invoice.fiscal_status)
      ) {
        throw new ConflictException(
          'La venta ya tiene factura fiscal: no se puede modificar.',
        );
      }
      if (input.items.some((item) => item.deviceId)) {
        throw new BadRequestException(
          'Los equipos con IMEI no se agregan a una venta mayorista.',
        );
      }
      const calculation = await this.calculate(
        tx,
        context.companyId,
        await this.resolveUnlisted(tx, context.companyId, input.items),
      );
      const paid = sale.payment
        .filter((payment) => payment.status === 'COMPLETED')
        .reduce((sum, row) => sum.plus(row.total), new Prisma.Decimal(0));
      if (calculation.total.lessThan(paid)) {
        throw new ConflictException(
          `El cliente ya pagó $ ${paid.toFixed(2)}: el total no puede quedar por debajo.`,
        );
      }

      const changes = new Map<
        string,
        {
          productId: string;
          variantId?: string;
          productName: string;
          quantity: Prisma.Decimal;
        }
      >();
      const add = (
        productId: string,
        variantId: string | undefined,
        productName: string,
        quantity: Prisma.Decimal,
      ) => {
        const key = `${productId}:${variantId ?? ''}`;
        const current = changes.get(key);
        changes.set(key, {
          productId,
          variantId,
          productName,
          quantity: quantity.plus(current?.quantity ?? 0),
        });
      };
      for (const item of sale.sale_item) {
        if (!item.product.tracks_stock) continue;
        add(
          item.product_id,
          item.variant_id ?? undefined,
          item.product_name,
          item.quantity.negated(),
        );
      }
      for (const item of calculation.items) {
        if (!item.tracksStock) continue;
        add(item.productId, item.variantId, item.productName, item.quantity);
      }
      // Returns first: variants may share one product-level balance.
      const moves = [...changes.values()].sort((a, b) =>
        a.quantity.comparedTo(b.quantity),
      );
      for (const move of moves) {
        await this.moveStock(
          tx,
          context,
          sale,
          move,
          move.quantity,
          `Modificación de venta VTA-${this.saleNumber(sale.sale_number)}`,
        );
      }

      await this.repository.replaceItems(tx, {
        companyId: context.companyId,
        saleId: sale.id,
        notes: this.optional(input.notes),
        status: paid.isZero()
          ? 'CONFIRMED'
          : paid.equals(calculation.total)
            ? 'PAID'
            : 'PARTIALLY_PAID',
        ...calculation,
        ...this.receiptSnapshots(calculation),
      });
      await recalculateClientBalance(tx, context.companyId, sale.client_id);
      const updated = await this.repository.findByIdTx(
        tx,
        context.companyId,
        sale.id,
      );
      if (!updated) throw new NotFoundException('Venta no encontrada.');
      return updated;
    });
  }

  /**
   * Same DRAFT-sale creation as `create()`, but composable inside a caller's
   * own transaction (e.g. CatalogOrdersService.accept(), which needs the
   * client lookup/creation, this sale, and the catalog_order status update
   * to commit or roll back together). Never call this outside a transaction
   * opened by `stockRepository.transaction()`.
   */
  async createTx(
    tx: Parameters<SaleRepository['findProducts']>[0],
    context: SecurityContext,
    input: SaleInput,
  ) {
    await this.assertResources(
      tx,
      context.companyId,
      input.branchId,
      input.warehouseId,
      input.clientId,
    );
    const lines = await this.resolveUnlisted(
      tx,
      context.companyId,
      input.items,
    );
    let calculation = await this.calculate(tx, context.companyId, lines);
    if (input.surchargePercent) {
      calculation = await this.calculate(tx, context.companyId, [
        ...lines,
        {
          productId: await ensureInternalProduct(
            tx,
            context.companyId,
            'SURCHARGE',
          ),
          quantity: 1,
          unitPriceOverride: this.money(
            calculation.total.mul(input.surchargePercent).div(100),
          ),
          nameOverride: `Recargo por tarjeta ${input.surchargePercent}%`,
        },
      ]);
    }
    return this.repository.create(tx, {
      companyId: context.companyId,
      branchId: input.branchId,
      warehouseId: input.warehouseId,
      clientId: input.clientId,
      userId: context.userId,
      notes: this.optional(input.notes),
      isWholesale: input.isWholesale,
      ...calculation,
    });
  }

  confirm(context: SecurityContext, id: string) {
    return this.stockRepository.transaction((tx) =>
      this.confirmTx(tx, context, id),
    );
  }

  private async confirmTx(
    tx: Parameters<SaleRepository['findProducts']>[0],
    context: SecurityContext,
    id: string,
  ) {
    const sale = await this.repository.findByIdTx(tx, context.companyId, id);
    if (!sale) throw new NotFoundException('Venta no encontrada.');
    if (sale.status !== 'DRAFT') {
      throw new ConflictException('La venta ya fue procesada.');
    }
    await this.assertResources(
      tx,
      context.companyId,
      sale.branch_id,
      sale.warehouse_id,
      sale.client_id ?? undefined,
    );
    const calculation = await this.calculate(
      tx,
      context.companyId,
      sale.sale_item.map((item): SaleLineInput => {
        // Device and internal-service lines keep the price agreed when the
        // draft was created (USD rate may have moved since).
        const internal =
          item.device_id !== null || isInternalProductCode(item.product.code);
        return {
          productId: item.product_id,
          variantId: item.variant_id ?? undefined,
          deviceId: item.device_id ?? undefined,
          warrantyDays: item.warranty_days ?? undefined,
          quantity: item.quantity.toNumber(),
          discountPercent: item.discount_percent.toNumber(),
          resalePrice: item.resale_price?.toNumber(),
          ...(item.manual_price
            ? {
                unitPriceOverride: item.unit_price,
                agreedSubtotal: item.subtotal,
              }
            : {}),
          ...(internal
            ? {
                unitPriceOverride: item.unit_price,
                nameOverride: item.product_name,
                codeOverride: item.product_code,
              }
            : {}),
        };
      }),
      sale.sale_item.map((item) => item.id),
    );

    for (const item of calculation.items) {
      if (!item.tracksStock) continue;
      await this.moveStock(
        tx,
        context,
        sale,
        // At the counter a case is charged even when its stock is not loaded.
        { ...item, allowShortage: item.phoneCase && !sale.is_wholesale },
        item.quantity,
        `Confirmación de venta VTA-${this.saleNumber(sale.sale_number)}`,
      );
    }

    await this.markDevicesSold(tx, context, sale, calculation.items);

    await this.repository.confirm(
      tx,
      context.companyId,
      sale.id,
      calculation,
      calculation.items.map((item) => ({
        id: item.id!,
        productName: item.productName,
        productCode: item.productCode,
        variantLabel: item.variantLabel,
        unitPrice: item.unitPrice,
        taxRate: item.taxRate,
        discountPercent: item.discountPercent,
        subtotal: item.subtotal,
        total: item.total,
      })),
    );
    const company = await this.repository.companySnapshot(
      tx,
      context.companyId,
    );
    if (!company) throw new NotFoundException('Empresa no encontrada.');
    const internalNumber = `INT-VTA-${sale.sale_number.toString().padStart(8, '0')}`;
    await this.repository.createInvoice(tx, {
      companyId: context.companyId,
      saleId: sale.id,
      internalNumber,
      companySnapshot: this.json(company),
      clientSnapshot: sale.client ? this.json(sale.client) : undefined,
      ...this.receiptSnapshots(calculation),
    });
    await recalculateClientBalance(tx, context.companyId, sale.client_id);
    const confirmed = await this.repository.findByIdTx(
      tx,
      context.companyId,
      sale.id,
    );
    if (!confirmed) throw new NotFoundException('Venta no encontrada.');
    return confirmed;
  }

  cancel(context: SecurityContext, id: string, input: CancelSaleDto) {
    return this.stockRepository.transaction(async (tx) => {
      const sale = await this.repository.findByIdTx(tx, context.companyId, id);
      if (!sale) throw new NotFoundException('Venta no encontrada.');
      if (sale.status === 'CANCELLED') {
        throw new ConflictException('La venta ya está cancelada.');
      }
      if (sale.status === 'DRAFT') {
        throw new ConflictException(
          'Un borrador no se cancela como venta confirmada.',
        );
      }
      if (sale.payment.some((payment) => payment.status === 'COMPLETED')) {
        throw new ConflictException(
          'Cancelá o reembolsá los pagos antes de cancelar la venta.',
        );
      }
      for (const item of sale.sale_item) {
        if (!item.product.tracks_stock) continue;
        // Units charged without stock never left the warehouse.
        const taken = await this.stockRepository.quantityTakenBySale(
          tx,
          context.companyId,
          sale.id,
          item.product_id,
          item.variant_id,
        );
        if (taken.lessThanOrEqualTo(0)) continue;
        const stockVariantId = await this.stockRepository.resolveStockVariantId(
          tx,
          context.companyId,
          sale.warehouse_id,
          item.product_id,
          item.variant_id ?? undefined,
        );
        await this.stockRepository.lockStock(
          tx,
          context.companyId,
          sale.warehouse_id,
          item.product_id,
          stockVariantId,
        );
        const stock = await this.stockRepository.upsertStock(
          tx,
          context.companyId,
          sale.warehouse_id,
          item.product_id,
          stockVariantId,
        );
        await this.stockRepository.updateQuantity(
          tx,
          stock.id,
          stock.quantity.plus(taken),
        );
        await this.stockRepository.createMovement(tx, {
          companyId: context.companyId,
          productId: item.product_id,
          variantId: item.variant_id ?? undefined,
          warehouseId: sale.warehouse_id,
          movementType: 'SALE_CANCEL',
          quantity: taken,
          referenceCode: `SALE-CANCEL-${sale.id}`,
          origin: 'SALE_CANCEL',
          observations: this.required(input.reason),
          actorUserId: context.userId,
        });
      }
      const voided = await voidSaleWarranties(
        tx,
        context.companyId,
        sale.id,
        `Venta anulada: ${this.required(input.reason)}`,
      );
      for (const item of sale.sale_item) {
        if (!item.device_id) continue;
        const released = await tx.device.updateMany({
          where: {
            id: item.device_id,
            company_id: context.companyId,
            sale_id: sale.id,
          },
          data: {
            status: 'IN_STOCK',
            sale_id: null,
            sold_at: null,
            sold_rate: null,
            sold_price_usd: null,
            warranty_until: null,
            updated_at: new Date(),
          },
        });
        if (released.count) {
          await tx.device_event.create({
            data: {
              company_id: context.companyId,
              device_id: item.device_id,
              event_type: 'SALE_CANCELLED',
              description: `Venta VTA-${this.saleNumber(sale.sale_number)} anulada: el equipo vuelve al stock${voided.count ? ' y su garantía queda anulada' : ''}.`,
              created_by: context.userId,
            },
          });
        }
      }
      await this.repository.cancel(
        tx,
        sale.id,
        context.userId,
        this.required(input.reason),
      );
      await recalculateClientBalance(tx, context.companyId, sale.client_id);
      return this.repository.findByIdTx(tx, context.companyId, sale.id);
    });
  }

  /**
   * Takes stock out of the sale's warehouse, or brings it back when the
   * quantity is negative. With allowShortage only the units in stock are
   * taken, so the balance never goes below zero.
   */
  private async moveStock(
    tx: Parameters<SaleRepository['findProducts']>[0],
    context: SecurityContext,
    sale: { id: string; warehouse_id: string },
    line: {
      productId: string;
      variantId?: string;
      productName: string;
      allowShortage?: boolean;
    },
    quantity: Prisma.Decimal,
    observations: string,
  ) {
    if (quantity.isZero()) return;
    const stockVariantId = await this.stockRepository.resolveStockVariantId(
      tx,
      context.companyId,
      sale.warehouse_id,
      line.productId,
      line.variantId,
    );
    await this.stockRepository.lockStock(
      tx,
      context.companyId,
      sale.warehouse_id,
      line.productId,
      stockVariantId,
    );
    const stock = await this.stockRepository.upsertStock(
      tx,
      context.companyId,
      sale.warehouse_id,
      line.productId,
      stockVariantId,
    );
    const moved =
      line.allowShortage && quantity.greaterThan(stock.quantity)
        ? stock.quantity
        : quantity;
    if (moved.isZero()) return;
    const nextQuantity = stock.quantity.minus(moved);
    if (quantity.isPositive() && nextQuantity.isNegative()) {
      throw new ConflictException(
        `Stock insuficiente para ${line.productName}.`,
      );
    }
    await this.stockRepository.updateQuantity(tx, stock.id, nextQuantity);
    const movement = quantity.isPositive() ? 'SALE' : 'SALE_CANCEL';
    await this.stockRepository.createMovement(tx, {
      companyId: context.companyId,
      productId: line.productId,
      variantId: line.variantId,
      warehouseId: sale.warehouse_id,
      movementType: movement,
      quantity: moved.abs(),
      referenceCode: `${movement === 'SALE' ? 'SALE' : 'SALE-CANCEL'}-${sale.id}`,
      origin: movement,
      observations,
      actorUserId: context.userId,
    });
  }

  private receiptSnapshots(
    calculation: Awaited<ReturnType<SalesService['calculate']>>,
  ) {
    return {
      itemsSnapshot: this.json(
        calculation.items.map((item) => ({
          productId: item.productId,
          code: item.productCode,
          name: item.productName,
          quantity: item.quantity.toString(),
          unitPrice: item.unitPrice.toString(),
          taxRate: item.taxRate.toString(),
          discountPercent: item.discountPercent.toString(),
          subtotal: item.subtotal.toString(),
          total: item.total.toString(),
          resalePrice: item.resalePrice?.toString(),
        })),
      ),
      totalsSnapshot: this.json({
        subtotal: calculation.subtotal.toString(),
        taxTotal: calculation.taxTotal.toString(),
        discountTotal: calculation.discountTotal.toString(),
        total: calculation.total.toString(),
      }),
    };
  }

  /** Goods described by hand hang from the hidden "not loaded" product. */
  private async resolveUnlisted(
    tx: Parameters<SaleRepository['findProducts']>[0],
    companyId: string,
    inputs: SaleLineInput[],
  ): Promise<SaleLineInput[]> {
    if (!inputs.some((item) => item.customName)) return inputs;
    const unlistedId = await ensureInternalProduct(tx, companyId, 'UNLISTED');
    return inputs.map((item) => {
      if (!item.customName) return item;
      const name = this.required(item.customName);
      if (item.productId || item.deviceId || item.variantId) {
        throw new BadRequestException(
          `${name} no puede ser a la vez un producto cargado y uno sin cargar.`,
        );
      }
      if (!item.unitPrice) {
        throw new BadRequestException(`Indicá el precio de ${name}.`);
      }
      return {
        productId: unlistedId,
        quantity: item.quantity,
        unitPriceOverride: new Prisma.Decimal(item.unitPrice),
        nameOverride: name,
        resalePrice: item.resalePrice,
      };
    });
  }

  private async calculate(
    tx: Parameters<SaleRepository['findProducts']>[0],
    companyId: string,
    inputs: SaleLineInput[],
    existingIds?: string[],
  ) {
    const keys = inputs.map((item, index) =>
      item.deviceId
        ? `device:${item.deviceId}`
        : // Lines with their own name share an internal product.
          item.nameOverride !== undefined
          ? `line:${index}`
          : `${item.productId}:${item.variantId ?? ''}`,
    );
    if (new Set(keys).size !== inputs.length) {
      throw new ConflictException(
        'Cada producto (o variante o equipo) debe aparecer una sola vez en la venta.',
      );
    }
    const devices = await this.resolveDevices(tx, companyId, inputs);
    const lines = inputs.map((input) =>
      input.deviceId
        ? { ...input, productId: devices.productId!, quantity: 1 }
        : input,
    );
    const uniqueProductIds = [...new Set(lines.map((item) => item.productId))];
    const products = await this.repository.findProducts(
      tx,
      companyId,
      uniqueProductIds,
    );
    if (products.length !== uniqueProductIds.length) {
      throw new NotFoundException(
        'Uno o más productos de la venta están inactivos o ya no existen. Reactivalos o quitálos de la venta.',
      );
    }
    const byId = new Map(products.map((product) => [product.id, product]));
    const items = lines.map((input, index) => {
      const product = byId.get(input.productId)!;
      const device = input.deviceId
        ? devices.byId.get(input.deviceId)
        : undefined;
      const variant =
        input.variantId && !device
          ? product.product_variant.find((v) => v.id === input.variantId)
          : undefined;
      if (input.variantId && !device && !variant) {
        throw new NotFoundException(
          `La variante seleccionada para ${product.name} ya no está disponible.`,
        );
      }
      const productName =
        input.nameOverride ?? (device ? deviceLabel(device) : product.name);
      const productCode =
        input.codeOverride ?? (device ? deviceCode(device) : product.code);
      const quantity = new Prisma.Decimal(input.quantity);
      const listPrice =
        input.unitPriceOverride ??
        (device
          ? devices.priceFor(device, input.priceList)
          : product.sale_price);
      const agreedPrice =
        input.unitPrice === undefined
          ? undefined
          : new Prisma.Decimal(input.unitPrice);
      // Below the list price it reads as a discount; above it, it simply is
      // the price of the line.
      const discounted = agreedPrice?.lessThan(listPrice) ?? false;
      const unitPrice = agreedPrice && !discounted ? agreedPrice : listPrice;
      if (unitPrice.lessThanOrEqualTo(0)) {
        throw new ConflictException(
          `${productName} no tiene un precio de venta válido.`,
        );
      }
      const discountPercent = agreedPrice
        ? discounted
          ? this.money(listPrice.minus(agreedPrice).div(listPrice).mul(100))
          : new Prisma.Decimal(0)
        : new Prisma.Decimal(input.discountPercent ?? 0);
      const gross = this.money(unitPrice.mul(quantity));
      // The agreed amount is exact: the stored percentage is rounded.
      const agreedSubtotal =
        input.agreedSubtotal ??
        (agreedPrice ? this.money(agreedPrice.mul(quantity)) : undefined);
      const subtotal =
        agreedSubtotal ??
        this.money(
          gross.minus(this.money(gross.mul(discountPercent).div(100))),
        );
      const discount = gross.minus(subtotal);
      const tax = this.money(subtotal.mul(product.tax_rate).div(100));
      return {
        id: existingIds?.[index],
        productId: product.id,
        variantId: variant?.id,
        variantLabel: variant?.label,
        deviceId: device?.id,
        warrantyDays: device ? input.warrantyDays : undefined,
        lineNumber: index + 1,
        productName,
        productCode,
        quantity,
        unitPrice,
        taxRate: product.tax_rate,
        discountPercent,
        manualPrice: agreedSubtotal !== undefined,
        resalePrice: input.resalePrice
          ? new Prisma.Decimal(input.resalePrice)
          : undefined,
        discount,
        subtotal,
        total: this.money(subtotal.plus(tax)),
        tax,
        tracksStock: product.tracks_stock,
        phoneCase: isPhoneCase({
          name: product.name,
          category: product.product_category?.name ?? null,
        }),
      };
    });
    return {
      items,
      subtotal: items.reduce(
        (total, item) => total.plus(item.subtotal),
        new Prisma.Decimal(0),
      ),
      taxTotal: items.reduce(
        (total, item) => total.plus(item.tax),
        new Prisma.Decimal(0),
      ),
      discountTotal: items.reduce(
        (total, item) => total.plus(item.discount),
        new Prisma.Decimal(0),
      ),
      total: items.reduce(
        (total, item) => total.plus(item.total),
        new Prisma.Decimal(0),
      ),
    };
  }

  /**
   * Loads the serialized units (IMEI) of a sale. They are priced in USD and
   * converted with the company's current rate; all of them hang from the
   * company's internal "device" product.
   */
  private async resolveDevices(
    tx: Parameters<SaleRepository['findProducts']>[0],
    companyId: string,
    inputs: SaleLineInput[],
  ) {
    const ids = inputs.flatMap((item) =>
      item.deviceId ? [item.deviceId] : [],
    );
    const empty = new Map<string, SaleDevice>();
    if (!ids.length) {
      return {
        byId: empty,
        productId: undefined,
        priceFor: (): Prisma.Decimal => new Prisma.Decimal(0),
      };
    }
    const productId = await ensureInternalProduct(tx, companyId, 'DEVICE');
    const found: SaleDevice[] = await tx.device.findMany({
      where: { id: { in: ids }, company_id: companyId },
      select: {
        id: true,
        model: true,
        capacity: true,
        color: true,
        condition: true,
        grade: true,
        imei: true,
        serial_number: true,
        status: true,
        price_usd: true,
        wholesale_price_usd: true,
      },
    });
    if (found.length !== ids.length) {
      throw new NotFoundException(
        'Uno o más equipos de la venta ya no existen.',
      );
    }
    for (const device of found) {
      if (!SELLABLE_STATUSES.includes(device.status as DeviceStatus)) {
        throw new ConflictException(
          `El equipo ${deviceLabel(device)} (${deviceCode(device)}) no está disponible para la venta.`,
        );
      }
    }
    const needsRate = inputs.some(
      (item) => item.deviceId && !item.unitPriceOverride,
    );
    const rate = needsRate ? await requireUsdRate(tx, companyId) : undefined;
    return {
      byId: new Map(found.map((device) => [device.id, device])),
      productId,
      priceFor: (device: SaleDevice, priceList?: 'RETAIL' | 'WHOLESALE') => {
        const usd =
          priceList === 'WHOLESALE' && device.wholesale_price_usd
            ? device.wholesale_price_usd
            : device.price_usd;
        return this.money(usd.mul(rate ?? 0));
      },
    };
  }

  private async assertResources(
    tx: Parameters<SaleRepository['findResources']>[0],
    companyId: string,
    branchId: string,
    warehouseId: string,
    clientId?: string,
  ) {
    const [branch, warehouse, client] = await this.repository.findResources(
      tx,
      companyId,
      branchId,
      warehouseId,
      clientId,
    );
    if (!branch) throw new NotFoundException('Sucursal no encontrada.');
    if (!warehouse) throw new NotFoundException('Depósito no encontrado.');
    if (!client) throw new NotFoundException('Cliente no encontrado.');
  }

  private async markDevicesSold(
    tx: Parameters<SaleRepository['findProducts']>[0],
    context: SecurityContext,
    sale: { id: string; sale_number: bigint; client_id: string | null },
    items: Array<{
      deviceId?: string;
      warrantyDays?: number;
      productCode: string;
      total: Prisma.Decimal;
    }>,
  ) {
    const lines = items.filter((item) => item.deviceId);
    if (!lines.length) return;
    const rate = await currentUsdRate(tx, context.companyId);
    const settings = await readWarrantySettings(tx, context.companyId);
    for (const line of lines) {
      const deviceId = line.deviceId!;
      await tx.$queryRaw`SELECT id FROM "device" WHERE id = ${deviceId}::uuid FOR UPDATE`;
      const device = await tx.device.findFirst({
        where: { id: deviceId, company_id: context.companyId },
        select: { status: true, warranty_days: true, condition: true },
      });
      if (
        !device ||
        !SELLABLE_STATUSES.includes(device.status as DeviceStatus)
      ) {
        throw new ConflictException(
          `El equipo ${line.productCode} ya no está disponible para la venta.`,
        );
      }
      const soldAt = new Date();
      const warrantyDays = resolveWarrantyDays(
        settings,
        device.condition,
        device.warranty_days,
        line.warrantyDays,
      );
      await tx.device.update({
        where: { id: deviceId },
        data: {
          status: 'SOLD',
          sale_id: sale.id,
          sold_at: soldAt,
          sold_rate: rate,
          sold_price_usd: rate ? money(line.total.div(rate)) : null,
          warranty_until: warrantyDays
            ? new Date(soldAt.getTime() + warrantyDays * 24 * 60 * 60 * 1000)
            : null,
          updated_at: soldAt,
        },
      });
      // The certificate is issued automatically with the sale: the seller
      // only prints it or sends the link, nothing to fill in by hand.
      const warranty = warrantyDays
        ? await issueDeviceWarranty(tx, {
            companyId: context.companyId,
            userId: context.userId,
            saleId: sale.id,
            clientId: sale.client_id,
            deviceId,
            days: warrantyDays,
            startsAt: soldAt,
            terms: settings.terms,
          })
        : null;
      await tx.device_event.create({
        data: {
          company_id: context.companyId,
          device_id: deviceId,
          event_type: 'SOLD',
          description: `Vendido en VTA-${this.saleNumber(sale.sale_number)} por $ ${line.total.toFixed(2)}${warranty ? ` con ${warrantyDays} días de garantía (GAR-${warranty.warranty_number.toString().padStart(6, '0')})` : ' sin garantía'}.`,
          created_by: context.userId,
        },
      });
    }
  }

  private saleNumber(value: bigint) {
    return value.toString().padStart(8, '0');
  }

  private money(value: Prisma.Decimal) {
    return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  }

  private optional(value?: string) {
    const normalized = value?.trim().replace(/\s+/g, ' ');
    return normalized || undefined;
  }

  private required(value: string) {
    return value.trim().replace(/\s+/g, ' ');
  }

  private json(value: unknown): Prisma.InputJsonValue {
    return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
  }
}
