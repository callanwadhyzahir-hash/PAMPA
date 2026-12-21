import { ConflictException } from '@nestjs/common';

import type { StorefrontService } from '../storefront/storefront.service';
import { AgentOrderService, parseOrderArgs } from './agent-order.service';
import type { AgentsRepository } from './agents.repository';

const PRODUCT = '1dec5410-e479-4e88-b5a6-8269fd8a749f';
const VARIANT = 'e83d765e-8758-4aab-b4d0-d6fd7df1bd51';
const context = {
  agentId: 'agent-1',
  conversationId: 'conv-1',
  ownerCompanyId: 'company-1',
};

function setup(submit = jest.fn()) {
  const repository = {
    findEnabledCatalogSlug: jest.fn().mockResolvedValue('valletech'),
    findConversation: jest
      .fn()
      .mockResolvedValue({ channel: 'WHATSAPP', contact_key: '5493834215208' }),
    upsertLead: jest.fn(),
    markNeedsHuman: jest.fn(),
  };
  const storefront = { submitOrder: submit };
  const service = new AgentOrderService(
    repository as unknown as AgentsRepository,
    storefront as unknown as StorefrontService,
  );
  return { service, repository, submit };
}

describe('parseOrderArgs', () => {
  it('merges repeated lines and defaults to pickup', () => {
    const result = parseOrderArgs({
      customerName: 'Ana Pérez',
      items: [
        { productId: PRODUCT, quantity: 1 },
        { productId: PRODUCT, quantity: 2 },
        { productId: PRODUCT, variantId: VARIANT, quantity: 1 },
      ],
    });
    expect(result).toMatchObject({
      delivery: 'PICKUP',
      lines: [
        { productId: PRODUCT, quantity: 3 },
        { productId: PRODUCT, variantId: VARIANT, quantity: 1 },
      ],
    });
  });

  it('asks for what is missing', () => {
    expect(parseOrderArgs({ items: [] })).toMatchObject({
      error: 'MISSING_NAME',
    });
    expect(parseOrderArgs({ customerName: 'Ana', items: [] })).toMatchObject({
      error: 'EMPTY_ORDER',
    });
    expect(
      parseOrderArgs({
        customerName: 'Ana',
        items: [{ productId: 'cargador usb-c', quantity: 1 }],
      }),
    ).toMatchObject({ error: 'INVALID_ITEM' });
    expect(
      parseOrderArgs({
        customerName: 'Ana',
        delivery: 'DELIVERY',
        items: [{ productId: PRODUCT, quantity: 1 }],
      }),
    ).toMatchObject({ error: 'MISSING_ADDRESS' });
  });
});

describe('AgentOrderService', () => {
  it('creates a store order with the chat phone and flags it for the team', async () => {
    const submit = jest.fn().mockResolvedValue({
      orderNumber: 'PED-00000012',
      total: { toFixed: () => '25000.00' },
      paymentMethod: 'TO_AGREE',
      paymentUrl: null,
      items: [
        {
          productName: 'Adaptador',
          variantLabel: null,
          quantity: { toString: () => '1' },
          subtotal: { toFixed: () => '25000.00' },
        },
      ],
    });
    const { service, repository } = setup(submit);

    const result = await service.create(context, {
      customerName: 'Ana Pérez',
      delivery: 'DELIVERY',
      address: 'Rivadavia 123, Centro',
      deliveryWhen: 'mañana a la tarde',
      items: [{ productId: PRODUCT, quantity: 1 }],
    });

    expect(result).toMatchObject({
      created: true,
      orderNumber: 'PED-00000012',
      delivery: 'A_COORDINAR',
    });
    const [slug, dto, key] = submit.mock.calls[0] as [
      string,
      { notes: string },
      string,
    ];
    expect(slug).toBe('valletech');
    expect(key).toBe('agent:conv-1');
    expect(dto).toMatchObject({
      customerPhone: '5493834215208',
      delivery: { optionId: 'pickup' },
    });
    expect(dto.notes).toContain('Rivadavia 123');
    expect(repository.markNeedsHuman).toHaveBeenCalledWith('conv-1');
  });

  it('returns the store message when the order is rejected', async () => {
    const submit = jest
      .fn()
      .mockRejectedValue(
        new ConflictException('Algunos productos ya no están disponibles.'),
      );
    const { service, repository } = setup(submit);

    const result = await service.create(context, {
      customerName: 'Ana Pérez',
      items: [{ productId: PRODUCT, quantity: 1 }],
    });

    expect(result).toEqual({
      error: 'ORDER_REJECTED',
      message: 'Algunos productos ya no están disponibles.',
    });
    expect(repository.markNeedsHuman).not.toHaveBeenCalled();
  });
});
