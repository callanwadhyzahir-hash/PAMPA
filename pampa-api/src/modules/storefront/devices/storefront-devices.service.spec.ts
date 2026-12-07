import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { StorefrontDevicesService } from './storefront-devices.service';

const catalog = {
  company_id: 'c1',
  show_devices: true,
  show_prices: true,
  show_availability: true,
};

let seq = 0;
function device(overrides: Partial<Record<string, unknown>> = {}) {
  seq += 1;
  return {
    id: `00000000-0000-0000-0000-${String(seq).padStart(12, '0')}`,
    model: 'iPhone 15',
    capacity: '128 GB',
    color: 'Negro',
    condition: 'NEW_SEALED',
    grade: null,
    battery_health: null,
    price_usd: new Prisma.Decimal(800),
    photos: [],
    created_at: new Date(),
    imei: '356789012345678',
    serial_number: null,
    ...overrides,
  };
}

function setup(
  devices: ReturnType<typeof device>[],
  rate: number | null = 1000,
) {
  const prisma = {
    exchange_rate: {
      findFirst: jest
        .fn()
        .mockResolvedValue(rate ? { rate: new Prisma.Decimal(rate) } : null),
    },
    device: {
      findMany: jest.fn().mockResolvedValue(devices),
      updateMany: jest.fn().mockResolvedValue({ count: devices.length }),
    },
    product: {
      findFirst: jest
        .fn()
        .mockResolvedValue({ id: 'p-device', is_active: true }),
    },
  };
  return { prisma, service: new StorefrontDevicesService(prisma as never) };
}

describe('StorefrontDevicesService.list', () => {
  it('groups new units and lists used units one by one', async () => {
    const { service } = setup([
      device(),
      device(),
      device({ condition: 'USED', battery_health: 88, grade: 'A' }),
    ]);
    const listings = await service.list(catalog);
    expect(listings).toHaveLength(2);
    const group = listings.find((l) => l.kind === 'GROUP')!;
    expect(group.availability).toBe('LOW_STOCK');
    expect(group.maxQuantity).toBe(2);
    expect(group.priceArs).toBe('800000.00');
    expect(group.priceUsd).toBe('800.00');
    const unit = listings.find((l) => l.kind === 'UNIT')!;
    expect(unit.batteryHealth).toBe(88);
    expect(unit.id.startsWith('u.')).toBe(true);
    // IMEI never leaks to the public listing.
    expect(JSON.stringify(listings)).not.toContain('356789012345678');
  });

  it('is empty when the store does not show devices or there is no USD rate', async () => {
    expect(
      await setup([device()]).service.list({ ...catalog, show_devices: false }),
    ).toEqual([]);
    expect(await setup([device()], null).service.list(catalog)).toEqual([]);
  });
});

describe('StorefrontDevicesService.reserve', () => {
  it('reserves units and prices them in ARS', async () => {
    const units = [device(), device()];
    const { prisma, service } = setup(units);
    const [listing] = await service.list(catalog);
    const reserved = await service.reserve(prisma as never, catalog, [
      { listingId: listing.id, quantity: 2 },
    ]);
    expect(reserved.map((r) => r.deviceId)).toEqual(units.map((u) => u.id));
    expect(reserved[0].unitPrice.toFixed(2)).toBe('800000.00');
    expect(reserved[0].productCode).toBe('356789012345678');
    const [update] = prisma.device.updateMany.mock.calls[0] as [
      { data: { status: string } },
    ];
    expect(update.data.status).toBe('RESERVED');
  });

  it('fails when a concurrent order already took a unit', async () => {
    const units = [device(), device()];
    const { prisma, service } = setup(units);
    const [listing] = await service.list(catalog);
    prisma.device.updateMany.mockResolvedValue({ count: 1 });
    await expect(
      service.reserve(prisma as never, catalog, [
        { listingId: listing.id, quantity: 2 },
      ]),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('fails when asking for more units than available', async () => {
    const { prisma, service } = setup([device()]);
    const [listing] = await service.list(catalog);
    await expect(
      service.reserve(prisma as never, catalog, [
        { listingId: listing.id, quantity: 3 },
      ]),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects forged listing ids', async () => {
    const { prisma, service } = setup([]);
    await expect(
      service.reserve(prisma as never, catalog, [
        { listingId: 'n.bm90LWpzb24', quantity: 1 },
      ]),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
