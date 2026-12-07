import { createHash } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { RateLimitService } from '../auth/rate-limit/rate-limit.service';
import { PrismaService } from '../../database/prisma.service';
import { CatalogRepository } from '../catalog/storefront/repositories/catalog.repository';
import { CatalogOrderNotifier } from './checkout/catalog-order-notifier.service';
import { StorefrontCheckoutService } from './checkout/storefront-checkout.service';
import { StorefrontDevicesService } from './devices/storefront-devices.service';
import { ShippingQuoteDto } from './dto/shipping-quote.dto';
import { StorefrontProductQueryDto } from './dto/storefront-product-query.dto';
import { SubmitOrderDto } from './dto/submit-order.dto';
import { StorefrontRepository } from './repositories/storefront.repository';
import { parseTradeInSettings } from './trade-in/trade-in-settings';

type Availability = 'AVAILABLE' | 'LOW_STOCK' | 'OUT_OF_STOCK';

const ORDER_SUBMIT_LIMIT = 5;
const ORDER_SUBMIT_WINDOW_MS = 10 * 60 * 1000;
const QUOTE_LIMIT = 40;
const QUOTE_WINDOW_MS = 10 * 60 * 1000;

@Injectable()
export class StorefrontService {
  constructor(
    private readonly catalogRepository: CatalogRepository,
    private readonly repository: StorefrontRepository,
    private readonly prisma: PrismaService,
    private readonly rateLimit: RateLimitService,
    private readonly checkout: StorefrontCheckoutService,
    private readonly devices: StorefrontDevicesService,
    @Optional() private readonly notifier?: CatalogOrderNotifier,
  ) {}

  async getCatalog(slug: string) {
    const catalog = await this.requireCatalog(slug);
    return {
      slug: catalog.slug,
      displayName: catalog.display_name,
      description: catalog.description,
      logoUrl: catalog.logo_url,
      whatsapp: catalog.whatsapp,
      showPrices: catalog.show_prices,
      showAvailability: catalog.show_availability,
      showDevices: catalog.show_devices,
      tradeInEnabled: (() => {
        const tradeIn = parseTradeInSettings(catalog.trade_in_settings);
        return tradeIn.enabled && Object.keys(tradeIn.prices).length > 0;
      })(),
      contactEmail: catalog.contact_email,
      checkout: this.checkout.publicConfig(catalog),
    };
  }

  async listProducts(slug: string, query: StorefrontProductQueryDto) {
    const catalog = await this.requireCatalog(slug);
    const page = query.page ?? 1;
    const limit = query.limit ?? 24;
    const result = await this.repository.findProducts(
      catalog.company_id,
      catalog.warehouse_id,
      {
        search: query.search,
        categoryId: query.categoryId,
        page,
        limit,
        sort: query.sort,
      },
    );
    return {
      items: result.items.map((product) =>
        this.toPublicProduct(
          product,
          catalog.show_prices,
          catalog.show_availability,
        ),
      ),
      pagination: {
        page,
        limit,
        total: result.total,
        pages: Math.ceil(result.total / limit),
      },
    };
  }

  async getProduct(slug: string, productId: string) {
    const catalog = await this.requireCatalog(slug);
    const product = await this.repository.findProduct(
      catalog.company_id,
      catalog.warehouse_id,
      productId,
    );
    if (!product) throw new NotFoundException('Producto no disponible.');
    return this.toPublicProduct(
      product,
      catalog.show_prices,
      catalog.show_availability,
    );
  }

  async listDevices(slug: string) {
    const catalog = await this.requireCatalog(slug);
    return this.devices.list(catalog);
  }

  async getDevice(slug: string, listingId: string) {
    const catalog = await this.requireCatalog(slug);
    return this.devices.get(catalog, listingId);
  }

  async listCategories(slug: string) {
    const catalog = await this.requireCatalog(slug);
    return this.repository.findCategories(catalog.company_id);
  }

  async submitOrder(slug: string, input: SubmitOrderDto, clientIp: string) {
    const catalog = await this.requireCatalog(slug);

    await this.rateLimit.consume({
      action: 'catalog_order_submit',
      key: `${slug}:${clientIp}`,
      limit: ORDER_SUBMIT_LIMIT,
      windowMs: ORDER_SUBMIT_WINDOW_MS,
    });

    const deviceLines = input.devices ?? [];
    if (!input.items.length && !deviceLines.length) {
      throw new BadRequestException('Tu pedido está vacío.');
    }
    const uniqueKeys = new Set(
      input.items.map((item) => `${item.productId}:${item.variantId ?? ''}`),
    );
    if (uniqueKeys.size !== input.items.length) {
      throw new ConflictException(
        'Cada producto (o variante) debe aparecer una sola vez en el pedido.',
      );
    }
    const uniqueProductIds = [
      ...new Set(input.items.map((item) => item.productId)),
    ];
    const units =
      input.items.reduce((sum, item) => sum + item.quantity, 0) +
      deviceLines.reduce((sum, line) => sum + line.quantity, 0);
    const prepared = await this.checkout.prepare(
      catalog,
      { delivery: input.delivery, paymentMethod: input.paymentMethod },
      Math.ceil(units),
    );

    const created = await this.prisma.$transaction(async (tx) => {
      const products = uniqueProductIds.length
        ? await this.repository.findOrderableProducts(
            tx,
            catalog.company_id,
            catalog.warehouse_id,
            uniqueProductIds,
          )
        : [];
      const byId = new Map(products.map((product) => [product.id, product]));
      const missingProducts = uniqueProductIds.filter((id) => !byId.has(id));
      const invalidVariantProductIds = input.items
        .filter((item) => {
          if (!item.variantId) return false;
          const product = byId.get(item.productId);
          if (!product) return false;
          return !product.product_variant.some(
            (variant) => variant.id === item.variantId,
          );
        })
        .map((item) => item.productId);
      const unavailableProductIds = [
        ...new Set([...missingProducts, ...invalidVariantProductIds]),
      ];
      if (unavailableProductIds.length > 0) {
        throw new ConflictException({
          message:
            'Algunos productos de tu pedido ya no están disponibles. Revisá tu carrito.',
          details: {
            code: 'ITEMS_UNAVAILABLE',
            unavailableProductIds,
          },
        });
      }

      const insufficientProductIds = input.items
        .filter((item) => {
          const product = byId.get(item.productId)!;
          if (!product.tracks_stock) return false;
          const available = this.availableQuantity(
            product.stock,
            item.variantId,
          );
          return available.lessThan(item.quantity);
        })
        .map((item) => item.productId);
      if (insufficientProductIds.length > 0) {
        throw new ConflictException({
          message:
            'No hay stock suficiente para la cantidad pedida de algunos productos. Reducí la cantidad e intentá de nuevo.',
          details: {
            code: 'INSUFFICIENT_STOCK',
            unavailableProductIds: [...new Set(insufficientProductIds)],
          },
        });
      }

      const items = input.items.map((inputItem, index) => {
        const product = byId.get(inputItem.productId)!;
        const variant = inputItem.variantId
          ? product.product_variant.find((v) => v.id === inputItem.variantId)
          : undefined;
        const quantity = new Prisma.Decimal(inputItem.quantity);
        const unitPrice = this.taxInclusivePrice(
          product.sale_price,
          product.tax_rate,
        );
        const subtotal = unitPrice
          .mul(quantity)
          .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
        return {
          productId: product.id,
          variantId: variant?.id,
          variantLabel: variant?.label,
          deviceId: undefined as string | undefined,
          lineNumber: index + 1,
          productName: product.name,
          productCode: product.code,
          quantity,
          unitPrice,
          subtotal,
        };
      });
      const reservedDevices = await this.devices.reserve(
        tx,
        catalog,
        deviceLines,
      );
      items.push(
        ...reservedDevices.map((device, index) => ({
          productId: device.productId,
          variantId: undefined,
          variantLabel: undefined,
          deviceId: device.deviceId,
          lineNumber: items.length + index + 1,
          productName: device.productName,
          productCode: device.productCode,
          quantity: new Prisma.Decimal(1),
          unitPrice: device.unitPrice,
          subtotal: device.unitPrice,
        })),
      );
      const subtotal = items.reduce(
        (sum, item) => sum.plus(item.subtotal),
        new Prisma.Decimal(0),
      );
      const resolved = this.checkout.resolve(catalog, prepared, subtotal);
      const total = subtotal
        .minus(resolved.discount)
        .plus(resolved.shippingCost)
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

      const order = await this.repository.createOrder(tx, {
        companyId: catalog.company_id,
        catalogId: catalog.id,
        customerName: this.required(input.customerName),
        customerPhone: this.required(input.customerPhone),
        customerEmail: this.optional(input.customerEmail)?.toLocaleLowerCase(),
        notes: this.optional(input.notes),
        requesterIpHash: this.hashIp(clientIp),
        subtotal,
        total,
        checkout: {
          public_token: this.checkout.createPublicToken(),
          customer_document: input.customerDocument,
          delivery_method: resolved.option.method,
          shipping_label: resolved.option.label.slice(0, 150),
          shipping_cost: resolved.shippingCost,
          discount_amount: resolved.discount,
          shipping_address: resolved.address
            ? { ...resolved.address }
            : undefined,
          shipping_carrier: resolved.option.carrier ?? undefined,
          shipping_service: resolved.option.service ?? undefined,
          payment_method: resolved.paymentMethod,
        },
        items,
      });
      const orderNumber = `PED-${order.order_number.toString().padStart(8, '0')}`;
      await this.devices.logReservation(
        tx,
        catalog.company_id,
        reservedDevices.map((device) => device.deviceId),
        orderNumber,
      );

      return {
        id: order.id,
        orderNumber,
        publicToken: order.public_token,
        status: order.status,
        paymentMethod: resolved.paymentMethod,
        subtotal: order.subtotal,
        discount: resolved.discount,
        shippingCost: resolved.shippingCost,
        total: order.total,
        createdAt: order.created_at,
        items: order.catalog_order_item.map((item) => ({
          productName: item.product_name,
          variantLabel: item.variant_label,
          quantity: item.quantity,
          unitPrice: item.unit_price,
          subtotal: item.subtotal,
        })),
      };
    });

    let paymentUrl: string | null = null;
    let paymentError: string | null = null;
    if (created.paymentMethod === 'MERCADOPAGO') {
      try {
        paymentUrl = await this.checkout.createPaymentLink(catalog, created.id);
      } catch (error) {
        // The order is already saved: the buyer can retry paying from the
        // order page instead of losing the purchase.
        paymentError =
          error instanceof Error
            ? error.message
            : 'No pudimos generar el link de pago.';
      }
    }
    this.notifier?.orderCreated({
      storeName: catalog.display_name,
      storeSlug: catalog.slug,
      sellerEmail: catalog.contact_email,
      orderId: created.id,
      orderNumber: created.orderNumber,
      publicToken: created.publicToken ?? '',
      customerName: this.required(input.customerName),
      customerEmail: this.optional(input.customerEmail) ?? null,
      customerPhone: this.required(input.customerPhone),
      total: created.total.toFixed(2),
      paymentMethod: created.paymentMethod,
      deliveryLabel: null,
      items: created.items.map((item) => ({
        name: item.variantLabel
          ? `${item.productName} (${item.variantLabel})`
          : item.productName,
        quantity: item.quantity.toString(),
      })),
    });
    const { id: _id, ...publicResult } = created;
    void _id;
    return { ...publicResult, paymentUrl, paymentError };
  }

  async quoteShipping(slug: string, input: ShippingQuoteDto, clientIp: string) {
    const catalog = await this.requireCatalog(slug);
    await this.rateLimit.consume({
      action: 'catalog_shipping_quote',
      key: `${slug}:${clientIp}`,
      limit: QUOTE_LIMIT,
      windowMs: QUOTE_WINDOW_MS,
    });
    const productIds = [...new Set(input.items.map((item) => item.productId))];
    const products = await this.repository.findOrderableProducts(
      this.prisma,
      catalog.company_id,
      catalog.warehouse_id,
      productIds,
    );
    const byId = new Map(products.map((product) => [product.id, product]));
    let subtotal = 0;
    let units = 0;
    for (const item of input.items) {
      const product = byId.get(item.productId);
      if (!product) continue;
      units += item.quantity;
      subtotal += this.taxInclusivePrice(product.sale_price, product.tax_rate)
        .mul(item.quantity)
        .toNumber();
    }
    const devices = await this.devices.quote(catalog, input.devices ?? []);
    subtotal += devices.subtotal;
    units += devices.units;
    const options = await this.checkout.quote(
      catalog,
      input,
      subtotal,
      Math.ceil(units),
    );
    return { options, productsSubtotal: Math.round(subtotal * 100) / 100 };
  }

  async getOrder(slug: string, publicToken: string) {
    const catalog = await this.requireCatalog(slug);
    const order = await this.checkout.getPublicOrder(catalog, publicToken);
    return { ...order, whatsapp: catalog.whatsapp };
  }

  async retryPayment(slug: string, publicToken: string) {
    const catalog = await this.requireCatalog(slug);
    return this.checkout.retryPayment(catalog, publicToken);
  }

  async mercadoPagoNotification(slug: string, paymentId: string) {
    const catalog = await this.catalogRepository.findBySlugPublic(slug);
    if (!catalog) return { received: true };
    return this.checkout.handleMercadoPagoNotification(catalog, paymentId);
  }

  private async requireCatalog(slug: string) {
    const catalog = await this.catalogRepository.findBySlugPublic(slug);
    if (!catalog) throw new NotFoundException('Catálogo no disponible.');
    return catalog;
  }

  private toPublicProduct(
    product: {
      id: string;
      name: string;
      description: string | null;
      sale_price: Prisma.Decimal;
      tax_rate: Prisma.Decimal;
      unit: string;
      tracks_stock: boolean;
      image_url: string | null;
      catalog_featured: boolean;
      product_category: { id: string; name: string } | null;
      stock: Array<{
        quantity: Prisma.Decimal;
        minimum_quantity: Prisma.Decimal;
        variant_id: string | null;
      }>;
      product_variant: Array<{ id: string; label: string; sort_order: number }>;
    },
    showPrices: boolean,
    showAvailability: boolean,
  ) {
    const hasVariants = product.product_variant.length > 0;
    // Stock can be tracked per variant, or (legacy / simple loads) only at the
    // product level even when the product has variants. In that case every
    // variant shares the product-level balance instead of reading as empty.
    const tracksPerVariant = product.stock.some(
      (row) => row.variant_id !== null,
    );
    const productLevelStock = product.stock.filter(
      (row) => row.variant_id === null,
    );
    const variantAvailabilities = product.product_variant.map((variant) => ({
      id: variant.id,
      label: variant.label,
      availability: this.availability({
        tracks_stock: product.tracks_stock,
        stock: tracksPerVariant
          ? product.stock.filter((row) => row.variant_id === variant.id)
          : productLevelStock,
      }),
    }));
    const variants = hasVariants
      ? variantAvailabilities.map((variant) => ({
          id: variant.id,
          label: variant.label,
          availability: showAvailability ? variant.availability : null,
          inStock: variant.availability !== 'OUT_OF_STOCK',
        }))
      : null;
    const availability = hasVariants
      ? this.bestAvailability(variantAvailabilities.map((v) => v.availability))
      : this.availability({
          tracks_stock: product.tracks_stock,
          stock: productLevelStock,
        });
    return {
      id: product.id,
      name: product.name,
      description: product.description,
      unit: product.unit,
      imageUrl: product.image_url,
      featured: product.catalog_featured,
      category: product.product_category,
      // Final price the customer actually pays (IVA included) — never the
      // net sale_price. The confirmed Sale is still the authoritative total
      // (it recomputes from product.sale_price + tax_rate independently),
      // this is only meant to match it so nobody sees a lower number here
      // than what the merchant charges once they accept the order.
      price: showPrices
        ? this.taxInclusivePrice(product.sale_price, product.tax_rate)
        : null,
      availability: showAvailability ? availability : null,
      inStock: availability !== 'OUT_OF_STOCK',
      variants,
    };
  }

  private availableQuantity(
    stock: Array<{ quantity: Prisma.Decimal; variant_id: string | null }>,
    variantId?: string,
  ) {
    const tracksPerVariant = stock.some((row) => row.variant_id !== null);
    const rows =
      variantId && tracksPerVariant
        ? stock.filter((row) => row.variant_id === variantId)
        : stock.filter((row) => row.variant_id === null);
    return rows.reduce(
      (sum, row) => sum.plus(row.quantity),
      new Prisma.Decimal(0),
    );
  }

  private taxInclusivePrice(price: Prisma.Decimal, taxRate: Prisma.Decimal) {
    return price
      .mul(taxRate.div(100).plus(1))
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  }

  private availability(product: {
    tracks_stock: boolean;
    stock: Array<{
      quantity: Prisma.Decimal;
      minimum_quantity: Prisma.Decimal;
    }>;
  }): Availability {
    if (!product.tracks_stock) return 'AVAILABLE';
    const quantity = product.stock[0]?.quantity ?? new Prisma.Decimal(0);
    const minimum = product.stock[0]?.minimum_quantity ?? new Prisma.Decimal(0);
    if (quantity.lessThanOrEqualTo(0)) return 'OUT_OF_STOCK';
    const lowThreshold = minimum.greaterThan(0)
      ? minimum
      : new Prisma.Decimal(3);
    if (quantity.lessThanOrEqualTo(lowThreshold)) return 'LOW_STOCK';
    return 'AVAILABLE';
  }

  private bestAvailability(values: Availability[]): Availability {
    const rank: Record<Availability, number> = {
      AVAILABLE: 2,
      LOW_STOCK: 1,
      OUT_OF_STOCK: 0,
    };
    return values.reduce<Availability>(
      (best, current) => (rank[current] > rank[best] ? current : best),
      'OUT_OF_STOCK',
    );
  }

  private hashIp(ip: string) {
    return createHash('sha256').update(ip).digest('hex');
  }

  private required(value: string) {
    return value.trim().replace(/\s+/g, ' ');
  }

  private optional(value?: string) {
    const normalized = value?.trim().replace(/\s+/g, ' ');
    return normalized || undefined;
  }
}
