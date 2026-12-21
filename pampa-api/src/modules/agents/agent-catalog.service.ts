import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { StorefrontService } from '../storefront/storefront.service';
import { StorefrontTradeInService } from '../storefront/trade-in/storefront-trade-in.service';
import {
  TRADE_IN_ACCESSORIES,
  TRADE_IN_BATTERY,
  TRADE_IN_CONDITIONS,
  type TradeInAccessory,
  type TradeInBattery,
  type TradeInCondition,
} from '../storefront/trade-in/trade-in-settings';
import { AgentsRepository } from './agents.repository';

const MAX_PRODUCTS = 6;
const MAX_DEVICES = 6;

const AVAILABILITY_LABEL: Record<string, string> = {
  AVAILABLE: 'disponible',
  LOW_STOCK: 'últimas unidades',
  OUT_OF_STOCK: 'sin stock',
};

export interface AgentCatalogItem {
  type: 'producto' | 'equipo';
  /** For create_order (products only; devices are sold by a person). */
  productId?: string;
  variants?: Array<{ variantId: string; label: string }>;
  name: string;
  price: string | null;
  availability: string | null;
  url: string;
}

/**
 * What a STORE agent may tell a customer about the catalog: exactly what the
 * owner's public store shows (same prices, same availability scale, never a
 * stock count), read through StorefrontService so both stay in sync. A store
 * that is off answers STORE_DISABLED.
 */
@Injectable()
export class AgentCatalogService {
  private readonly frontendUrl: string;

  constructor(
    private readonly repository: AgentsRepository,
    private readonly storefront: StorefrontService,
    private readonly tradeIn: StorefrontTradeInService,
    config: ConfigService,
  ) {
    this.frontendUrl = (
      config.get<string>('FRONTEND_URL') || 'https://pampa-erp.com'
    ).replace(/\/+$/, '');
  }

  async search(
    companyId: string,
    query: string,
  ): Promise<{ items: AgentCatalogItem[] } | { error: string }> {
    const slug = await this.repository.findEnabledCatalogSlug(companyId);
    if (!slug) return { error: 'STORE_DISABLED' };
    const search = query.trim().slice(0, 80);
    const terms = search.toLowerCase().split(/\s+/).filter(Boolean);

    const [products, devices] = await Promise.all([
      this.storefront.listProducts(slug, {
        search: search || undefined,
        page: 1,
        limit: MAX_PRODUCTS,
      }),
      this.storefront.listDevices(slug),
    ]);

    const deviceItems: AgentCatalogItem[] = devices
      .filter((device) => {
        const haystack =
          `${device.title} ${device.conditionLabel}`.toLowerCase();
        return terms.every((term) => haystack.includes(term));
      })
      .slice(0, MAX_DEVICES)
      .map((device) => ({
        type: 'equipo',
        name: `${device.title} (${device.conditionLabel})${
          device.batteryHealth ? `, batería ${device.batteryHealth}%` : ''
        }`,
        price: device.priceArs
          ? `ARS ${device.priceArs}${device.priceUsd ? ` (USD ${device.priceUsd})` : ''}`
          : null,
        availability: device.availability
          ? AVAILABILITY_LABEL[device.availability]
          : null,
        url: `${this.frontendUrl}/c/${slug}/equipo/${encodeURIComponent(device.id)}`,
      }));

    const productItems: AgentCatalogItem[] = products.items.map((product) => ({
      type: 'producto',
      productId: product.id,
      variants: product.variants?.length
        ? product.variants
            .filter((variant) => variant.inStock)
            .map((variant) => ({ variantId: variant.id, label: variant.label }))
        : undefined,
      name: product.variants?.length
        ? `${product.name} (${product.variants
            .filter((variant) => variant.inStock)
            .map((variant) => variant.label)
            .join(', ')})`
        : product.name,
      price: product.price === null ? null : `ARS ${String(product.price)}`,
      availability: product.availability
        ? AVAILABILITY_LABEL[product.availability]
        : null,
      url: `${this.frontendUrl}/c/${slug}/producto/${product.id}`,
    }));

    return { items: [...deviceItems, ...productItems] };
  }

  /**
   * Plan canje quote for the chat: with incomplete answers it returns the
   * options the store accepts (models, conditions, battery ranges) so the
   * agent knows what to ask; with all answers, the store's own quote.
   */
  async quoteTradeIn(
    companyId: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    const slug = await this.repository.findEnabledCatalogSlug(companyId);
    if (!slug) return { error: 'STORE_DISABLED' };
    const config = await this.tradeIn.publicConfig(slug);
    if (!config.enabled) return { error: 'TRADE_IN_DISABLED' };
    const quoteUrl = `${this.frontendUrl}/c/${slug}/plan-canje`;

    const model = typeof args.model === 'string' ? args.model.trim() : '';
    const capacity =
      typeof args.capacity === 'string' ? args.capacity.trim() : '';
    // The model may write "iphone 13 pro" / "128GB": compare without case or spaces.
    const loose = (value: string) => value.toLowerCase().replace(/\s+/g, '');
    const match = config.models.find(
      (item) => loose(item.model) === loose(model),
    );
    const condition = TRADE_IN_CONDITIONS.find((v) => v === args.condition);
    const battery = TRADE_IN_BATTERY.find((v) => v === args.battery);
    const options = {
      models: config.models,
      conditions: config.conditions.map(({ value, label, detail }) => ({
        value,
        label,
        detail,
      })),
      battery: config.battery,
      accessories: config.accessories,
      acceptsFaulty: config.acceptsFaulty,
      quoteUrl,
    };
    if (!match) {
      return model
        ? { accepted: false, reason: 'MODEL_NOT_ACCEPTED', ...options }
        : { needs: ['model'], ...options };
    }
    const capacityMatch = match.capacities.find(
      (item) => loose(item) === loose(capacity),
    );
    const missing = [
      !capacityMatch && 'capacity',
      !condition && 'condition',
      !battery && 'battery',
      typeof args.unlocked !== 'boolean' && 'unlocked',
      typeof args.works !== 'boolean' && 'works',
    ].filter(Boolean);
    if (missing.length > 0) return { needs: missing, ...options };

    const accessoryArgs: Record<TradeInAccessory, string> = {
      BOX: 'withBox',
      CABLE: 'withCable',
      CHARGER: 'withCharger',
    };
    const accessories = TRADE_IN_ACCESSORIES.filter(
      (key) => args[accessoryArgs[key]] === true,
    );
    const quote = await this.tradeIn.quoteForAgent(slug, {
      model: match.model,
      capacity: capacityMatch!,
      condition: condition as TradeInCondition,
      battery: battery as TradeInBattery,
      unlocked: args.unlocked as boolean,
      works: args.works as boolean,
      accessories,
    });
    return { ...quote, quoteUrl, notes: config.notes };
  }
}
