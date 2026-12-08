import type { ConfigService } from '@nestjs/config';

import type { StorefrontService } from '../storefront/storefront.service';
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
  const service = new AgentCatalogService(
    repository as unknown as AgentsRepository,
    storefront as unknown as StorefrontService,
    config as unknown as ConfigService,
  );
  return { service, storefront };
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
});
