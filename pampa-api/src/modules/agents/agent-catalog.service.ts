import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { StorefrontService } from '../storefront/storefront.service';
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
}
