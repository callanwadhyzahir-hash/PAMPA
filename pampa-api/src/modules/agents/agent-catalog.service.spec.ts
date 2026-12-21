import type { ConfigService } from '@nestjs/config';

import type { StorefrontService } from '../storefront/storefront.service';
import type { StorefrontTradeInService } from '../storefront/trade-in/storefront-trade-in.service';
import { AgentCatalogService } from './agent-catalog.service';
import type { AgentsRepository } from './agents.repository';

function setup(slug: string | null = 'nova-icenter') {
  const repository = {
    findEnabledCatalogSlug: jest.fn().mockResolvedValue(slug),
  };
  const storefront = {
    listProducts: jest.fn().mockResolvedValue({
      items: [
        {
          id: 'p1',
          name: 'Cargador USB-C 20W',
          price: '45000.00',
          availability: 'LOW_STOCK',
          variants: null,
        },
      ],
    }),
    listDevices: jest.fn().mockResolvedValue([
      {
        id: 'g1',
        title: 'iPhone 15 Pro 256 GB Negro',
        conditionLabel: 'Nuevo sellado',
        batteryHealth: null,
        priceArs: '2028550',
        priceUsd: '1399',
        availability: 'AVAILABLE',
      },
      {
        id: 'g2',
        title: 'iPhone 13 128 GB',
        conditionLabel: 'Usado',
        batteryHealth: 88,
        priceArs: '700000',
        priceUsd: null,
        availability: 'AVAILABLE',
      },
    ]),
  };
  const config = {
    get: () => 'https://pampa-erp.com/',
  };
  const tradeIn = {
    publicConfig: jest.fn().mockResolvedValue({
      enabled: true,
      notes: 'Sujeto a revisión.',
      models: [{ model: 'iPhone 13 Pro', capacities: ['128 GB', '256 GB'] }],
      conditions: [{ value: 'MUY_BUENO', label: 'Muy bueno', detail: 'x' }],
      battery: [{ value: 'B90', label: '90% – 94%' }],
      accessories: [{ value: 'BOX', label: 'Caja original' }],
      acceptsFaulty: false,
    }),
    quoteForAgent: jest.fn().mockResolvedValue({
      accepted: true,
      valueUsd: 420,
      valueArs: '600000.00',
      validUntil: '2026-12-10T00:00:00.000Z',
    }),
  };
  const service = new AgentCatalogService(
    repository as unknown as AgentsRepository,
    storefront as unknown as StorefrontService,
    tradeIn as unknown as StorefrontTradeInService,
    config as unknown as ConfigService,
  );
  return { service, storefront, tradeIn };
}

describe('AgentCatalogService', () => {
  it('answers with what the public store shows, with links', async () => {
    const { service, storefront } = setup();
    const result = await service.search('company-1', 'iphone 15');

    expect(storefront.listProducts).toHaveBeenCalledWith('nova-icenter', {
      search: 'iphone 15',
      page: 1,
      limit: 6,
    });
    expect(result).toEqual({
      items: [
        {
          type: 'equipo',
          name: 'iPhone 15 Pro 256 GB Negro (Nuevo sellado)',
          price: 'ARS 2028550 (USD 1399)',
          availability: 'disponible',
          url: 'https://pampa-erp.com/c/nova-icenter/equipo/g1',
        },
        {
          type: 'producto',
          name: 'Cargador USB-C 20W',
          price: 'ARS 45000.00',
          productId: 'p1',
          availability: 'últimas unidades',
          url: 'https://pampa-erp.com/c/nova-icenter/producto/p1',
        },
      ],
    });
  });

  it('says the store is off instead of reading any data', async () => {
    const { service, storefront } = setup(null);
    await expect(service.search('company-1', 'iphone')).resolves.toEqual({
      error: 'STORE_DISABLED',
    });
    expect(storefront.listProducts).not.toHaveBeenCalled();
  });

  it('asks for what is missing before quoting a trade-in', async () => {
    const { service, tradeIn } = setup();
    const result = await service.quoteTradeIn('company-1', {
      model: 'iphone 13 pro',
      capacity: '128gb',
    });
    expect(result).toMatchObject({
      needs: ['condition', 'battery', 'unlocked', 'works'],
      quoteUrl: 'https://pampa-erp.com/c/nova-icenter/plan-canje',
    });
    expect(tradeIn.quoteForAgent).not.toHaveBeenCalled();
  });

  it('quotes a trade-in with the store settings', async () => {
    const { service, tradeIn } = setup();
    const result = await service.quoteTradeIn('company-1', {
      model: 'iphone 13 pro',
      capacity: '128GB',
      condition: 'MUY_BUENO',
      battery: 'B90',
      unlocked: true,
      works: true,
      withBox: true,
      withCharger: false,
    });
    expect(tradeIn.quoteForAgent).toHaveBeenCalledWith('nova-icenter', {
      model: 'iPhone 13 Pro',
      capacity: '128 GB',
      condition: 'MUY_BUENO',
      battery: 'B90',
      unlocked: true,
      works: true,
      accessories: ['BOX'],
    });
    expect(result).toMatchObject({ accepted: true, valueUsd: 420 });
  });
});
