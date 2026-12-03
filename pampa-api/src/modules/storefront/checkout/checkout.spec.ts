import { Prisma } from '@prisma/client';

import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../../../database/prisma.service';
import {
  normalizePostalCode,
  parsePaymentSettings,
  parseShippingSettings,
} from './checkout-settings';
import type { CheckoutSecretCipher } from './checkout-secret-cipher';
import type { EnviaClient } from './envia.client';
import {
  mapMercadoPagoStatus,
  type MercadoPagoClient,
} from './mercadopago.client';
import { computeShippingOptions, paymentDiscount } from './shipping-calculator';
import {
  StorefrontCheckoutService,
  type CheckoutCatalog,
} from './storefront-checkout.service';

describe('checkout settings', () => {
  it('defaults to the legacy behaviour (pickup + coordinate with the seller)', () => {
    const payments = parsePaymentSettings(null);
    const shipping = parseShippingSettings('garbage');
    expect(payments.toAgree.enabled).toBe(true);
    expect(payments.mercadopago.enabled).toBe(false);
    expect(shipping.pickup.enabled).toBe(true);
    expect(shipping.national.enabled).toBe(false);
  });

  it('sanitizes hostile or out-of-range values', () => {
    const payments = parsePaymentSettings({
      transfer: {
        enabled: true,
        cbu: '0000-0031-0009 4567 8901 23x',
        discountPercent: 99,
      },
      mercadopago: { enabled: true, maxInstallments: 100 },
    });
    expect(payments.transfer.cbu).toBe('0000003100094567890123');
    expect(payments.transfer.discountPercent).toBe(50);
    expect(payments.mercadopago.maxInstallments).toBe(24);

    const shipping = parseShippingSettings({
      national: { enabled: true, provincePrices: { X: '5000', ZZ: 1, B: -3 } },
      local: { enabled: true, postalCodes: ['B1636ABC', '1640', 'nope'] },
      freeShippingFrom: 0,
    });
    expect(shipping.national.provincePrices).toEqual({ X: 5000 });
    expect(shipping.local.postalCodes).toEqual(['1636', '1640']);
    expect(shipping.freeShippingFrom).toBeNull();
  });

  it('normalizes Argentine postal codes (CPA and legacy)', () => {
    expect(normalizePostalCode('c1425bxa')).toBe('1425');
    expect(normalizePostalCode('5000')).toBe('5000');
    expect(normalizePostalCode('12')).toBeNull();
  });
});

describe('computeShippingOptions', () => {
  const shipping = parseShippingSettings({
    pickup: { enabled: true, address: 'Av. Siempreviva 742' },
    local: { enabled: true, price: 1500, postalCodes: ['1636'] },
    national: {
      enabled: true,
      defaultPrice: 6000,
      provincePrices: { X: 4500 },
    },
    freeShippingFrom: 50000,
  });

  it('offers pickup, local delivery inside the area and the province rate', () => {
    const options = computeShippingOptions(
      shipping,
      { postalCode: '1636', province: 'B' },
      10000,
    );
    expect(options.map((o) => [o.id, o.price])).toEqual([
      ['pickup', 0],
      ['local', 1500],
      ['national', 6000],
    ]);
  });

  it('uses the province override and hides local delivery outside its area', () => {
    const options = computeShippingOptions(
      shipping,
      { postalCode: '5000', province: 'X' },
      10000,
    );
    expect(options.map((o) => [o.id, o.price])).toEqual([
      ['pickup', 0],
      ['national', 4500],
    ]);
  });

  it('applies free shipping from the threshold, keeping the original price', () => {
    const options = computeShippingOptions(
      shipping,
      { postalCode: '5000', province: 'X' },
      50000,
      [
        {
          carrier: 'andreani',
          carrierLabel: 'Andreani',
          service: 'standard',
          serviceLabel: 'Estándar',
          price: 7000,
          eta: '3-5 días',
        },
      ],
    );
    const carrier = options.find((o) => o.id === 'envia:andreani:standard');
    expect(carrier).toMatchObject({ price: 0, originalPrice: 7000 });
    expect(options.find((o) => o.id === 'national')?.price).toBe(0);
  });

  it('computes payment discounts on the products subtotal', () => {
    expect(paymentDiscount(10000, 10)).toBe(1000);
    expect(paymentDiscount(999.99, 0)).toBe(0);
  });
});

describe('StorefrontCheckoutService', () => {
  const prisma = {
    catalog_order: {
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const service = new StorefrontCheckoutService(
    prisma as unknown as PrismaService,
    {
      isConfigured: () => true,
      decrypt: () => 'APP_USR-x',
    } as unknown as CheckoutSecretCipher,
    {} as MercadoPagoClient,
    {} as EnviaClient,
    { get: () => undefined } as unknown as ConfigService,
  );
  const catalog: CheckoutCatalog = {
    id: 'catalog-a',
    company_id: 'company-a',
    slug: 'mi-negocio',
    display_name: 'Mi Negocio',
    whatsapp: null,
    payment_settings: {
      mercadopago: { enabled: true },
      transfer: { enabled: true, alias: 'mi.negocio.mp', discountPercent: 10 },
    },
    shipping_settings: { national: { enabled: true, defaultPrice: 5000 } },
    min_order_amount: null,
    mp_access_token_enc: 'enc',
    mp_connected_at: new Date(),
    envia_api_key_enc: null,
  };
  const orderId = '3f1c2b4a-1111-4222-8333-944455556666';

  beforeEach(() => jest.clearAllMocks());

  it('exposes only configured payment methods, without secrets', () => {
    const config = service.publicConfig(catalog);
    expect(config.paymentMethods.map((m) => m.method)).toEqual([
      'MERCADOPAGO',
      'TRANSFER',
      'TO_AGREE',
    ]);
    expect(JSON.stringify(config)).not.toContain('mi.negocio.mp');
  });

  it('recomputes shipping and discount server-side', async () => {
    const prepared = await service.prepare(
      catalog,
      {
        paymentMethod: 'TRANSFER',
        delivery: {
          optionId: 'national',
          address: {
            street: 'San Martín',
            number: '100',
            city: 'Córdoba',
            province: 'x',
            postalCode: 'X5000ABC',
          },
        },
      },
      2,
    );
    const resolved = service.resolve(
      catalog,
      prepared,
      new Prisma.Decimal(20000),
    );
    expect(resolved.shippingCost.toNumber()).toBe(5000);
    expect(resolved.discount.toNumber()).toBe(2000);
    expect(resolved.address?.postalCode).toBe('5000');
  });

  it('rejects a payment method the seller did not enable', async () => {
    await expect(
      service.prepare(catalog, { paymentMethod: 'CASH' }, 1),
    ).rejects.toThrow('medio de pago');
  });

  it('does not approve an MP payment that does not cover the order total', async () => {
    prisma.catalog_order.findFirst.mockResolvedValue({
      id: orderId,
      total: new Prisma.Decimal(10000),
      payment_status: 'PENDING',
      mp_payment_id: null,
    });
    await service.applyPayment(catalog, orderId, {
      id: '123',
      status: 'approved',
      statusDetail: null,
      externalReference: orderId,
      transactionAmount: 100,
      currency: 'ARS',
      dateApproved: null,
      paymentMethod: 'visa',
    });
    const [[updateArgs]] = prisma.catalog_order.updateMany.mock.calls as Array<
      [{ data: { payment_status: string } }]
    >;
    expect(updateArgs.data.payment_status).toBe('IN_PROCESS');
  });

  it('never moves an approved order backwards except on refund', async () => {
    prisma.catalog_order.findFirst.mockResolvedValue({
      id: orderId,
      total: new Prisma.Decimal(10000),
      payment_status: 'APPROVED',
      mp_payment_id: '1',
    });
    const changed = await service.applyPayment(catalog, orderId, {
      id: '2',
      status: 'rejected',
      statusDetail: null,
      externalReference: orderId,
      transactionAmount: 10000,
      currency: 'ARS',
      dateApproved: null,
      paymentMethod: 'visa',
    });
    expect(changed).toBe(false);
    expect(prisma.catalog_order.updateMany).not.toHaveBeenCalled();
  });

  it('maps Mercado Pago statuses', () => {
    expect(mapMercadoPagoStatus('approved')).toBe('APPROVED');
    expect(mapMercadoPagoStatus('pending')).toBe('IN_PROCESS');
    expect(mapMercadoPagoStatus('charged_back')).toBe('REFUNDED');
  });
});
