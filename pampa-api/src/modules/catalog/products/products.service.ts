import { randomBytes } from 'node:crypto';

import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { canSeeCosts } from '../../../common/interceptors/cost-visibility.interceptor';
import type { SecurityContext } from '../../auth/types/security-context';
import { isLowStock } from '../../inventory/stock/low-stock';
import { CreateProductDto } from './dto/create-product.dto';
import { ProductQueryDto } from './dto/product-query.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import {
  INSIGHTS_PERIOD_DAYS,
  buildProductInsights,
  matchInsight,
  type ProductInsight,
} from './product-insights';
import {
  groupCases,
  searchProducts,
  type ProductSearch,
} from './product-search';
import { ProductRepository } from './repositories/product.repository';

// Code 128-safe alphabet without visually ambiguous characters (0/O, 1/I).
const BARCODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BARCODE_NAMESPACE = 'PMP';
const BARCODE_SUFFIX_LENGTH = 12;
const BARCODE_GENERATION_ATTEMPTS = 5;

@Injectable()
export class ProductsService {
  constructor(private readonly repository: ProductRepository) {}

  async findAll(context: SecurityContext, query: ProductQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filters = {
      categoryId: query.categoryId,
      isActive: query.isActive,
      ids: query.insight
        ? await this.insightIds(context, query.insight)
        : undefined,
    };
    const search = this.normalizeOptional(query.search);
    const result =
      search || query.caseBrand || query.caseModel
        ? await this.searchPage(context, { ...query, search }, filters, {
            page,
            limit,
          })
        : await this.repository.findAll(context.companyId, {
            ...filters,
            page,
            limit,
          });
    return {
      items: result.items.map((product) => this.withStockSummary(product)),
      pagination: {
        page,
        limit,
        total: result.total,
        pages: Math.ceil(result.total / limit),
      },
    };
  }

  /** One page of the ranked matches, in ranking order. */
  private async searchPage(
    context: SecurityContext,
    search: ProductSearch,
    filters: { categoryId?: string; isActive?: boolean; ids?: string[] },
    { page, limit }: { page: number; limit: number },
  ) {
    const matches = searchProducts(
      await this.repository.searchRows(context.companyId, filters),
      search,
    );
    const ids = matches
      .slice((page - 1) * limit, page * limit)
      .map((row) => row.id);
    if (ids.length === 0) return { items: [], total: matches.length };
    const { items } = await this.repository.findAll(context.companyId, {
      ids,
      page: 1,
      limit,
    });
    return {
      items: items.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)),
      total: matches.length,
    };
  }

  /** Active phone cases grouped by brand and model. */
  async caseModels(context: SecurityContext) {
    return groupCases(
      await this.repository.searchRows(context.companyId, { isActive: true }),
    );
  }

  /** Figures shown on top of the products page. */
  async insights(context: SecurityContext) {
    return buildProductInsights(
      await this.insightRows(context),
      canSeeCosts(context),
    );
  }

  private async insightIds(context: SecurityContext, insight: ProductInsight) {
    if (insight === 'BELOW_COST' && !canSeeCosts(context)) {
      throw new ForbiddenException('No tenés permiso para ver costos.');
    }
    return matchInsight(await this.insightRows(context), insight).map(
      (row) => row.id,
    );
  }

  private insightRows(context: SecurityContext) {
    return this.repository.insightRows(
      context.companyId,
      new Date(Date.now() - INSIGHTS_PERIOD_DAYS * 24 * 60 * 60 * 1000),
    );
  }

  async findOne(context: SecurityContext, id: string) {
    const product = await this.repository.findById(context.companyId, id);
    if (!product) throw new NotFoundException('Producto no encontrado.');
    return this.withStockSummary(product);
  }

  async findByBarcode(context: SecurityContext, barcode: string) {
    const normalized = this.normalizeRequired(barcode);
    const product = await this.repository.findByBarcode(
      context.companyId,
      normalized,
    );
    if (!product) throw new NotFoundException('Producto no encontrado.');
    return this.withStockSummary(product);
  }

  async generateBarcode(
    context: SecurityContext,
  ): Promise<{ barcode: string }> {
    for (let attempt = 0; attempt < BARCODE_GENERATION_ATTEMPTS; attempt++) {
      const candidate = this.buildBarcodeCandidate();
      const taken = await this.repository.existsByBarcode(
        context.companyId,
        candidate,
      );
      if (!taken) return { barcode: candidate };
    }
    throw new ConflictException(
      'No se pudo generar un código de barras único. Intentá nuevamente.',
    );
  }

  private buildBarcodeCandidate(): string {
    const bytes = randomBytes(BARCODE_SUFFIX_LENGTH);
    let suffix = '';
    for (let i = 0; i < BARCODE_SUFFIX_LENGTH; i++) {
      suffix += BARCODE_ALPHABET[bytes[i] % BARCODE_ALPHABET.length];
    }
    return `${BARCODE_NAMESPACE}-${suffix}`;
  }

  async create(context: SecurityContext, input: CreateProductDto) {
    const code = this.normalizeCode(input.code);
    const barcode = this.normalizeOptional(input.barcode);
    const extraBarcodes = this.normalizeExtraBarcodes(
      input.extraBarcodes,
      barcode,
    );
    await this.assertCategory(context.companyId, input.categoryId);
    await this.assertUnique(context.companyId, code, barcode);
    await this.assertBarcodesFree(context.companyId, extraBarcodes);

    try {
      const product = await this.repository.create(context.companyId, {
        categoryId: input.categoryId,
        code,
        barcode,
        name: this.normalizeRequired(input.name),
        description: this.normalizeOptional(input.description),
        productType: input.productType ?? 'PRODUCT',
        unit: this.normalizeCode(input.unit ?? 'UNIT'),
        cost: new Prisma.Decimal(input.cost),
        salePrice: new Prisma.Decimal(input.salePrice),
        taxRate: new Prisma.Decimal(input.taxRate ?? 21),
        tracksStock: input.tracksStock ?? true,
        isActive: input.isActive ?? true,
        catalogVisible: input.catalogVisible,
        catalogFeatured: input.catalogFeatured,
        catalogPosition: input.catalogPosition,
        extraBarcodes,
      });
      return this.withStockSummary(product);
    } catch (error) {
      this.mapConstraintError(error);
    }
  }

  async update(context: SecurityContext, id: string, input: UpdateProductDto) {
    const existing = await this.findOne(context, id);
    await this.assertCategory(context.companyId, input.categoryId);
    const code =
      input.code === undefined ? undefined : this.normalizeCode(input.code);
    const barcode =
      input.barcode === undefined
        ? undefined
        : (this.normalizeOptional(input.barcode) ?? null);
    if (code || barcode) {
      await this.assertUnique(
        context.companyId,
        code,
        barcode ?? undefined,
        id,
      );
    }
    const extraBarcodes =
      input.extraBarcodes === undefined
        ? undefined
        : this.normalizeExtraBarcodes(
            input.extraBarcodes,
            barcode === undefined
              ? (existing.barcode ?? undefined)
              : (barcode ?? undefined),
          );
    // A new main barcode must not clash with this product's own extra codes
    // unless they are being replaced in the same request.
    const extrasAfter = extraBarcodes ?? existing.extra_barcodes;
    if (barcode && extrasAfter.includes(barcode)) {
      throw new ConflictException(
        'Ese código ya está entre los códigos adicionales del producto.',
      );
    }
    if (extraBarcodes) {
      await this.assertBarcodesFree(context.companyId, extraBarcodes, id);
    }

    try {
      if (extraBarcodes) {
        await this.repository.replaceExtraBarcodes(
          context.companyId,
          id,
          extraBarcodes,
        );
      }
      const product = await this.repository.update(context.companyId, id, {
        categoryId: input.categoryId,
        code,
        barcode,
        name:
          input.name === undefined
            ? undefined
            : this.normalizeRequired(input.name),
        description:
          input.description === undefined
            ? undefined
            : (this.normalizeOptional(input.description) ?? null),
        productType: input.productType,
        unit:
          input.unit === undefined ? undefined : this.normalizeCode(input.unit),
        // Users who cannot see costs never overwrite them.
        cost:
          input.cost === undefined || !canSeeCosts(context)
            ? undefined
            : new Prisma.Decimal(input.cost),
        salePrice:
          input.salePrice === undefined
            ? undefined
            : new Prisma.Decimal(input.salePrice),
        taxRate:
          input.taxRate === undefined
            ? undefined
            : new Prisma.Decimal(input.taxRate),
        tracksStock: input.tracksStock,
        isActive: input.isActive,
        catalogVisible: input.catalogVisible,
        catalogFeatured: input.catalogFeatured,
        catalogPosition: input.catalogPosition,
      });
      if (!product) throw new NotFoundException('Producto no encontrado.');
      return this.withStockSummary(product);
    } catch (error) {
      this.mapConstraintError(error);
    }
  }

  async deactivate(context: SecurityContext, id: string) {
    const product = await this.repository.deactivate(context.companyId, id);
    if (!product) throw new NotFoundException('Producto no encontrado.');
    return this.withStockSummary(product);
  }

  /** Returns the image pathname so the caller can clean up the stored blob. */
  async deletePermanently(context: SecurityContext, id: string) {
    const result = await this.repository.deletePermanently(
      context.companyId,
      id,
    );
    if (result.status === 'not_found') {
      throw new NotFoundException('Producto no encontrado.');
    }
    if (result.status === 'internal') {
      throw new ConflictException(
        'Este producto es interno del sistema y no se puede eliminar.',
      );
    }
    if (result.status === 'in_use') {
      throw new ConflictException(
        `No se puede eliminar: el producto ya figura en ${result.usage.join(', ')}. Desactivalo para ocultarlo.`,
      );
    }
    return { imagePathname: result.imagePathname };
  }

  async setCatalogVisibility(
    context: SecurityContext,
    productIds: string[],
    visible: boolean,
  ) {
    const uniqueIds = [...new Set(productIds)];
    const updated = await this.repository.setCatalogVisibility(
      context.companyId,
      uniqueIds,
      visible,
    );
    return { updated };
  }

  /** Used by Carga inteligente de stock to flag likely duplicates before import — see ProductRepository.findDuplicateCandidates. */
  findDuplicateCandidates(
    context: SecurityContext,
    input: { barcodes: string[]; names: string[] },
  ) {
    return this.repository.findDuplicateCandidates(
      context.companyId,
      input.barcodes,
      input.names,
    );
  }

  /**
   * Deterministic, human-readable SKU for a Carga inteligente de stock
   * import — no AI call needed to name a product. Derives from the name
   * (uppercased, accents stripped) and appends a numeric suffix only if
   * that base is already taken, checked against the same uniqueness the
   * manual create-product form enforces.
   */
  async generateCodeFromName(
    context: SecurityContext,
    name: string,
  ): Promise<string> {
    const base = name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLocaleUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    const safeBase = base || 'PROD';
    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = attempt === 0 ? safeBase : `${safeBase}-${attempt + 1}`;
      const taken = await this.repository.findByCodeOrBarcode(
        context.companyId,
        candidate,
      );
      if (!taken) return candidate;
    }
    throw new ConflictException(
      'No se pudo generar un código único para el producto. Asigná uno manualmente.',
    );
  }

  async findStock(context: SecurityContext, id: string) {
    await this.findOne(context, id);
    return this.repository.findStock(context.companyId, id);
  }

  async findMovements(context: SecurityContext, id: string) {
    await this.findOne(context, id);
    return this.repository.findMovements(context.companyId, id);
  }

  private async assertCategory(companyId: string, categoryId?: string) {
    if (
      categoryId &&
      !(await this.repository.findActiveCategory(companyId, categoryId))
    ) {
      throw new NotFoundException('Categoría no encontrada.');
    }
  }

  private async assertUnique(
    companyId: string,
    code?: string,
    barcode?: string,
    excludeId?: string,
  ) {
    if (!code && !barcode) return;
    const duplicate = await this.repository.findByCodeOrBarcode(
      companyId,
      code,
      barcode,
      excludeId,
    );
    if (!duplicate) {
      // The main barcode must not be an extra barcode of another product either.
      if (barcode)
        await this.assertBarcodesFree(companyId, [barcode], excludeId);
      return;
    }
    if (code && duplicate.code.toLocaleUpperCase() === code) {
      throw new ConflictException('Ya existe un producto con ese SKU.');
    }
    throw new ConflictException(
      'Ya existe un producto con ese código de barras.',
    );
  }

  /** Trims, drops blanks, duplicates and the product's own main barcode. */
  private normalizeExtraBarcodes(values: string[] | undefined, main?: string) {
    const result: string[] = [];
    for (const value of values ?? []) {
      const normalized = this.normalizeOptional(value);
      if (normalized && normalized !== main && !result.includes(normalized)) {
        result.push(normalized);
      }
    }
    return result;
  }

  private async assertBarcodesFree(
    companyId: string,
    barcodes: string[],
    excludeId?: string,
  ) {
    const taken = await this.repository.findTakenBarcode(
      companyId,
      barcodes,
      excludeId,
    );
    if (taken) {
      throw new ConflictException(
        `El código ${taken.barcode} ya lo usa el producto ${taken.productName}.`,
      );
    }
  }

  private normalizeRequired(value: string) {
    return value.trim().replace(/\s+/g, ' ');
  }

  private normalizeOptional(value?: string) {
    const normalized = value?.trim().replace(/\s+/g, ' ');
    return normalized || undefined;
  }

  private normalizeCode(value: string) {
    return this.normalizeRequired(value).toLocaleUpperCase();
  }

  private withStockSummary<
    T extends {
      stock: Array<{
        quantity: Prisma.Decimal;
        minimum_quantity: Prisma.Decimal;
      }>;
      product_barcode: Array<{ barcode: string }>;
    },
  >({ product_barcode, ...product }: T) {
    const totalStock = product.stock.reduce(
      (total, row) => total.plus(row.quantity),
      new Prisma.Decimal(0),
    );
    const minimumStock = product.stock.reduce(
      (total, row) => total.plus(row.minimum_quantity),
      new Prisma.Decimal(0),
    );
    return {
      ...product,
      extra_barcodes: product_barcode.map((row) => row.barcode),
      total_stock: totalStock,
      minimum_stock: minimumStock,
      // Same rule as the dashboard and stock summary: "out of stock" covers
      // products never loaded into a warehouse, and "low stock" only applies
      // while there is stock left.
      out_of_stock: totalStock.lessThanOrEqualTo(0),
      low_stock: isLowStock(totalStock, minimumStock),
    };
  }

  private mapConstraintError(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        'El SKU o código de barras ya existe en la empresa.',
      );
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2003'
    ) {
      throw new NotFoundException('Categoría no encontrada.');
    }
    throw error;
  }
}
