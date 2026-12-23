import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { INTERNAL_PRODUCTS } from '../../../apple/shared/internal-products';
import { PrismaService } from '../../../../database/prisma.service';
import type { ProductInsightRow } from '../product-insights';
import type { ProductSearchRow } from '../product-search';

const productSelect = {
  id: true,
  category_id: true,
  code: true,
  barcode: true,
  name: true,
  description: true,
  product_type: true,
  unit: true,
  cost: true,
  sale_price: true,
  tax_rate: true,
  tracks_stock: true,
  is_active: true,
  image_url: true,
  catalog_visible: true,
  catalog_featured: true,
  catalog_position: true,
  created_at: true,
  updated_at: true,
  product_category: {
    select: { id: true, name: true, is_active: true },
  },
  company: {
    select: {
      currency: { select: { id: true, code: true, name: true, symbol: true } },
    },
  },
  stock: {
    select: {
      id: true,
      warehouse_id: true,
      variant_id: true,
      quantity: true,
      minimum_quantity: true,
      maximum_quantity: true,
      warehouse: {
        select: { id: true, name: true, code: true, is_active: true },
      },
    },
  },
  product_variant: {
    where: { is_active: true },
    select: { id: true, label: true, sku_suffix: true, sort_order: true },
    orderBy: { sort_order: 'asc' },
  },
  product_barcode: {
    select: { barcode: true },
    orderBy: { created_at: 'asc' },
  },
} satisfies Prisma.productSelect;

/** Matches a product by its main barcode or any of its extra barcodes. */
function barcodeWhere(barcode: string): Prisma.productWhereInput {
  return {
    OR: [{ barcode }, { product_barcode: { some: { barcode } } }],
  };
}

interface ProductFilters {
  categoryId?: string;
  isActive?: boolean;
  ids?: string[];
  page: number;
  limit: number;
}

const INTERNAL_PRODUCT_CODES = Object.values(INTERNAL_PRODUCTS).map(
  (item) => item.code,
);

@Injectable()
export class ProductRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(companyId: string, filters: ProductFilters) {
    const where: Prisma.productWhereInput = {
      company_id: companyId,
      // Hidden helper products for IMEI devices and repair services.
      code: { notIn: INTERNAL_PRODUCT_CODES },
      ...(filters.ids ? { id: { in: filters.ids } } : {}),
      ...(filters.categoryId ? { category_id: filters.categoryId } : {}),
      ...(filters.isActive === undefined
        ? {}
        : { is_active: filters.isActive }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        select: productSelect,
        orderBy: [{ is_active: 'desc' }, { name: 'asc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      this.prisma.product.count({ where }),
    ]);
    return { items, total };
  }

  /** Light rows of the whole catalog, matched and ranked in memory. */
  async searchRows(
    companyId: string,
    filters: Pick<ProductFilters, 'categoryId' | 'isActive' | 'ids'>,
  ): Promise<ProductSearchRow[]> {
    const rows = await this.prisma.product.findMany({
      where: {
        company_id: companyId,
        code: { notIn: INTERNAL_PRODUCT_CODES },
        ...(filters.ids ? { id: { in: filters.ids } } : {}),
        ...(filters.categoryId ? { category_id: filters.categoryId } : {}),
        ...(filters.isActive === undefined
          ? {}
          : { is_active: filters.isActive }),
      },
      select: {
        id: true,
        name: true,
        code: true,
        barcode: true,
        is_active: true,
        product_category: { select: { name: true } },
        product_barcode: { select: { barcode: true } },
        product_variant: {
          where: { is_active: true },
          select: { label: true },
        },
        stock: { select: { quantity: true } },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      code: row.code,
      isActive: row.is_active,
      category: row.product_category?.name ?? null,
      barcodes: [
        ...(row.barcode ? [row.barcode] : []),
        ...row.product_barcode.map((item) => item.barcode),
      ],
      variants: row.product_variant.map((item) => item.label),
      units: row.stock.reduce((sum, item) => sum + Number(item.quantity), 0),
    }));
  }

  /** Every active product with its stock and what it sold since `since`. */
  insightRows(companyId: string, since: Date) {
    return this.prisma.$queryRaw<ProductInsightRow[]>`
      SELECT p."id", p."name", p."unit",
             p."image_url" AS "imageUrl",
             p."tracks_stock" AS "tracksStock",
             p."sale_price" AS "salePrice",
             p."cost",
             COALESCE(st."quantity", 0) AS "quantity",
             COALESCE(st."minimum", 0) AS "minimum",
             COALESCE(sl."sold", 0) AS "sold",
             COALESCE(sl."revenue", 0) AS "revenue",
             p."created_at" < ${since} AS "established",
             EXISTS (
               SELECT 1 FROM "stock_movement" sm
               WHERE sm."product_id" = p."id" AND sm."company_id" = p."company_id"
                 AND sm."origin" = 'REPAIR' AND sm."created_at" >= ${since}
             ) AS "usedInRepairs"
      FROM "product" p
      LEFT JOIN (
        SELECT "product_id", SUM("quantity") AS "quantity",
               SUM("minimum_quantity") AS "minimum"
        FROM "stock" WHERE "company_id" = ${companyId}::uuid
        GROUP BY "product_id"
      ) st ON st."product_id" = p."id"
      LEFT JOIN (
        SELECT si."product_id", SUM(si."quantity") AS "sold",
               SUM(si."total") AS "revenue"
        FROM "sale_item" si JOIN "sale" s ON s."id" = si."sale_id"
        WHERE s."company_id" = ${companyId}::uuid
          AND s."status" NOT IN ('DRAFT', 'CANCELLED')
          AND s."sale_date" >= ${since}
        GROUP BY si."product_id"
      ) sl ON sl."product_id" = p."id"
      WHERE p."company_id" = ${companyId}::uuid
        AND p."is_active" = true
        AND p."code" NOT IN (${Prisma.join(INTERNAL_PRODUCT_CODES)})
      ORDER BY p."name"
    `;
  }

  findById(companyId: string, id: string) {
    return this.prisma.product.findFirst({
      where: { id, company_id: companyId },
      select: productSelect,
    });
  }

  findByBarcode(companyId: string, barcode: string) {
    return this.prisma.product.findFirst({
      where: { company_id: companyId, ...barcodeWhere(barcode) },
      select: productSelect,
    });
  }

  existsByBarcode(companyId: string, barcode: string) {
    return this.prisma.product
      .findFirst({
        where: { company_id: companyId, ...barcodeWhere(barcode) },
        select: { id: true },
      })
      .then((product) => product !== null);
  }

  /** First barcode of the list already used by another product, main or extra. */
  async findTakenBarcode(
    companyId: string,
    barcodes: string[],
    excludeId?: string,
  ): Promise<{ barcode: string; productName: string } | null> {
    if (barcodes.length === 0) return null;
    const exclude = excludeId ? { id: { not: excludeId } } : {};
    const main = await this.prisma.product.findFirst({
      where: { company_id: companyId, ...exclude, barcode: { in: barcodes } },
      select: { barcode: true, name: true },
    });
    if (main?.barcode) return { barcode: main.barcode, productName: main.name };
    const extra = await this.prisma.product_barcode.findFirst({
      where: {
        company_id: companyId,
        barcode: { in: barcodes },
        ...(excludeId ? { product_id: { not: excludeId } } : {}),
      },
      select: { barcode: true, product: { select: { name: true } } },
    });
    return extra
      ? { barcode: extra.barcode, productName: extra.product.name }
      : null;
  }

  findByCodeOrBarcode(
    companyId: string,
    code?: string,
    barcode?: string,
    excludeId?: string,
  ) {
    return this.prisma.product.findFirst({
      where: {
        company_id: companyId,
        ...(excludeId ? { id: { not: excludeId } } : {}),
        OR: [
          ...(code
            ? [{ code: { equals: code, mode: 'insensitive' as const } }]
            : []),
          ...(barcode ? [{ barcode }] : []),
        ],
      },
      select: { id: true, code: true, barcode: true },
    });
  }

  /**
   * One batch query for Carga inteligente de stock's duplicate detection —
   * every extracted barcode (exact) and name (fuzzy) in a single round
   * trip, instead of a query per line item. Callers match candidates back
   * to their own items themselves; this just narrows the company's catalog
   * down to what's worth comparing against.
   */
  findDuplicateCandidates(
    companyId: string,
    barcodes: string[],
    names: string[],
  ) {
    if (barcodes.length === 0 && names.length === 0) return Promise.resolve([]);
    return this.prisma.product.findMany({
      where: {
        company_id: companyId,
        OR: [
          ...(barcodes.length
            ? [
                { barcode: { in: barcodes } },
                { product_barcode: { some: { barcode: { in: barcodes } } } },
              ]
            : []),
          ...(names.length
            ? [
                {
                  OR: names.map((name) => ({
                    name: { contains: name, mode: 'insensitive' as const },
                  })),
                },
              ]
            : []),
        ],
      },
      select: {
        id: true,
        code: true,
        barcode: true,
        name: true,
        product_barcode: { select: { barcode: true } },
      },
      take: 200,
    });
  }

  findActiveCategory(companyId: string, id: string) {
    return this.prisma.product_category.findFirst({
      where: { id, company_id: companyId, is_active: true },
      select: { id: true },
    });
  }

  create(
    companyId: string,
    data: {
      categoryId?: string;
      code: string;
      barcode?: string;
      name: string;
      description?: string;
      productType: string;
      unit: string;
      cost: Prisma.Decimal;
      salePrice: Prisma.Decimal;
      taxRate: Prisma.Decimal;
      tracksStock: boolean;
      isActive: boolean;
      catalogVisible?: boolean;
      catalogFeatured?: boolean;
      catalogPosition?: number;
      extraBarcodes?: string[];
    },
  ) {
    return this.prisma.product.create({
      data: {
        company_id: companyId,
        category_id: data.categoryId,
        code: data.code,
        barcode: data.barcode,
        name: data.name,
        description: data.description,
        product_type: data.productType,
        unit: data.unit,
        cost: data.cost,
        sale_price: data.salePrice,
        tax_rate: data.taxRate,
        tracks_stock: data.tracksStock,
        is_active: data.isActive,
        catalog_visible: data.catalogVisible ?? false,
        catalog_featured: data.catalogFeatured ?? false,
        catalog_position: data.catalogPosition ?? 0,
        ...(data.extraBarcodes?.length
          ? {
              product_barcode: {
                createMany: {
                  data: data.extraBarcodes.map((barcode) => ({ barcode })),
                },
              },
            }
          : {}),
      },
      select: productSelect,
    });
  }

  /** Replaces the whole set of extra barcodes of a product. */
  async replaceExtraBarcodes(
    companyId: string,
    productId: string,
    barcodes: string[],
  ) {
    await this.prisma.$transaction([
      this.prisma.product_barcode.deleteMany({
        where: { company_id: companyId, product_id: productId },
      }),
      this.prisma.product_barcode.createMany({
        data: barcodes.map((barcode) => ({
          company_id: companyId,
          product_id: productId,
          barcode,
        })),
      }),
    ]);
  }

  async update(
    companyId: string,
    id: string,
    data: {
      categoryId?: string | null;
      code?: string;
      barcode?: string | null;
      name?: string;
      description?: string | null;
      productType?: string;
      unit?: string;
      cost?: Prisma.Decimal;
      salePrice?: Prisma.Decimal;
      taxRate?: Prisma.Decimal;
      tracksStock?: boolean;
      isActive?: boolean;
      catalogVisible?: boolean;
      catalogFeatured?: boolean;
      catalogPosition?: number;
    },
  ) {
    const result = await this.prisma.product.updateMany({
      where: { id, company_id: companyId },
      data: {
        category_id: data.categoryId,
        code: data.code,
        barcode: data.barcode,
        name: data.name,
        description: data.description,
        product_type: data.productType,
        unit: data.unit,
        cost: data.cost,
        sale_price: data.salePrice,
        tax_rate: data.taxRate,
        tracks_stock: data.tracksStock,
        is_active: data.isActive,
        catalog_visible: data.catalogVisible,
        catalog_featured: data.catalogFeatured,
        catalog_position: data.catalogPosition,
      },
    });
    return result.count === 1 ? this.findById(companyId, id) : null;
  }

  deactivate(companyId: string, id: string) {
    return this.update(companyId, id, { isActive: false });
  }

  /**
   * Permanently removes a product with its stock, stock movements, variants,
   * marketplace links and intake lines. Purchase-order lines and part requests
   * keep their free-text name and lose only the link. Products already used in
   * sales, online orders or repairs are refused so those records stay intact.
   */
  async deletePermanently(
    companyId: string,
    id: string,
  ): Promise<
    | { status: 'not_found' }
    | { status: 'internal' }
    | { status: 'in_use'; usage: string[] }
    | { status: 'deleted'; imagePathname: string | null }
  > {
    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id, company_id: companyId },
        select: { code: true, image_pathname: true },
      });
      if (!product) return { status: 'not_found' as const };
      if (
        (INTERNAL_PRODUCT_CODES as readonly string[]).includes(product.code)
      ) {
        return { status: 'internal' as const };
      }

      const scope = { product_id: id, company_id: companyId };
      const [sales, catalogOrders, repairs] = await Promise.all([
        tx.sale_item.count({ where: scope }),
        tx.catalog_order_item.count({ where: scope }),
        tx.repair_order_part.count({ where: scope }),
      ]);
      const usage = [
        sales > 0 ? 'ventas' : null,
        catalogOrders > 0 ? 'pedidos de la tienda' : null,
        repairs > 0 ? 'reparaciones' : null,
      ].filter((item): item is string => item !== null);
      if (usage.length > 0) return { status: 'in_use' as const, usage };

      const receiptItems = await tx.stock_receipt_item.findMany({
        where: scope,
        select: { stock_receipt_id: true },
      });
      const receiptIds = [
        ...new Set(receiptItems.map((item) => item.stock_receipt_id)),
      ];

      await tx.stock_receipt_item.deleteMany({ where: scope });
      for (const receiptId of receiptIds) {
        const remaining = await tx.stock_receipt_item.findMany({
          where: { stock_receipt_id: receiptId, company_id: companyId },
          select: { quantity: true, unit_cost: true },
        });
        const totalCost = remaining.reduce(
          (sum, item) => sum.add(item.quantity.mul(item.unit_cost ?? 0)),
          new Prisma.Decimal(0),
        );
        await tx.stock_receipt.updateMany({
          where: { id: receiptId, company_id: companyId },
          data: { total_cost: totalCost.toDecimalPlaces(2) },
        });
      }

      await tx.purchase_order_item.updateMany({
        where: scope,
        data: { product_id: null, variant_id: null },
      });
      await tx.repair_part_request.updateMany({
        where: scope,
        data: { product_id: null },
      });
      await tx.mercadolibre_product_link.deleteMany({ where: scope });
      await tx.stock_movement.deleteMany({ where: scope });
      await tx.stock.deleteMany({ where: scope });
      await tx.product_variant.deleteMany({ where: scope });
      await tx.product.deleteMany({ where: { id, company_id: companyId } });

      return {
        status: 'deleted' as const,
        imagePathname: product.image_pathname,
      };
    });
  }

  async setCatalogVisibility(
    companyId: string,
    ids: string[],
    visible: boolean,
  ) {
    const result = await this.prisma.product.updateMany({
      where: { id: { in: ids }, company_id: companyId },
      data: { catalog_visible: visible },
    });
    return result.count;
  }

  findStock(companyId: string, productId: string) {
    return this.prisma.stock.findMany({
      where: {
        product_id: productId,
        product: { company_id: companyId },
        warehouse: { company_id: companyId },
      },
      select: {
        id: true,
        quantity: true,
        minimum_quantity: true,
        maximum_quantity: true,
        warehouse: {
          select: { id: true, name: true, code: true, is_active: true },
        },
      },
      orderBy: { warehouse: { name: 'asc' } },
    });
  }

  findImageMeta(companyId: string, id: string) {
    return this.prisma.product.findFirst({
      where: { id, company_id: companyId },
      select: { id: true, image_pathname: true },
    });
  }

  async setImage(
    companyId: string,
    id: string,
    data: { imageUrl: string; imagePathname: string },
  ) {
    const result = await this.prisma.product.updateMany({
      where: { id, company_id: companyId },
      data: { image_url: data.imageUrl, image_pathname: data.imagePathname },
    });
    return result.count === 1
      ? this.prisma.product.findFirst({
          where: { id, company_id: companyId },
          select: { id: true, image_url: true },
        })
      : null;
  }

  async clearImage(companyId: string, id: string) {
    const result = await this.prisma.product.updateMany({
      where: { id, company_id: companyId },
      data: { image_url: null, image_pathname: null },
    });
    return result.count === 1;
  }

  findMovements(companyId: string, productId: string) {
    return this.prisma.stock_movement.findMany({
      where: {
        product_id: productId,
        product: { company_id: companyId },
        warehouse: { company_id: companyId },
      },
      select: {
        id: true,
        movement_type: true,
        quantity: true,
        reference_id: true,
        observations: true,
        created_at: true,
        warehouse: { select: { id: true, name: true, code: true } },
        user: { select: { id: true, first_name: true, last_name: true } },
      },
      orderBy: { created_at: 'desc' },
      take: 100,
    });
  }
}
