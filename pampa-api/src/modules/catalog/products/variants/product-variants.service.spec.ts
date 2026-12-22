import { ConflictException } from '@nestjs/common';

import type { SecurityContext } from '../../../auth/types/security-context';
import { ProductVariantsService } from './product-variants.service';
import { ProductVariantRepository } from './repositories/product-variant.repository';

const context = { companyId: 'company-1', userId: 'user-1' } as SecurityContext;

describe('ProductVariantsService.create', () => {
  function setup(existing: { id: string; is_active: boolean } | null) {
    const repository = {
      findProductRef: jest.fn().mockResolvedValue({ id: 'product-1' }),
      findByLabel: jest.fn().mockResolvedValue(existing),
      create: jest.fn().mockResolvedValue({ id: 'new' }),
      update: jest.fn().mockResolvedValue({ id: 'old' }),
    };
    const service = new ProductVariantsService(
      repository as unknown as ProductVariantRepository,
    );
    return { repository, service };
  }

  it('creates a new variant', async () => {
    const { repository, service } = setup(null);
    await service.create(context, 'product-1', { label: ' Rojo ' });
    expect(repository.create).toHaveBeenCalledWith(
      'company-1',
      'product-1',
      expect.objectContaining({ label: 'Rojo' }),
    );
  });

  it('restores a removed variant with the same label', async () => {
    const { repository, service } = setup({ id: 'old', is_active: false });
    await expect(
      service.create(context, 'product-1', { label: 'Rojo' }),
    ).resolves.toEqual({ id: 'old' });
    expect(repository.update).toHaveBeenCalledWith(
      'company-1',
      'old',
      expect.objectContaining({ isActive: true }),
    );
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('rejects a label already in use', async () => {
    const { service } = setup({ id: 'old', is_active: true });
    await expect(
      service.create(context, 'product-1', { label: 'Rojo' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('ProductVariantRepository.deactivateOrDelete', () => {
  function setup(movements: number) {
    const count = (value: number) => ({
      count: jest.fn().mockResolvedValue(value),
    });
    const tx = {
      product_variant: {
        findFirst: jest.fn().mockResolvedValue({ id: 'variant-1' }),
        update: jest.fn(),
        delete: jest.fn(),
      },
      stock: {
        findFirst: jest.fn().mockResolvedValue(null),
        deleteMany: jest.fn(),
      },
      sale_item: count(0),
      catalog_order_item: count(0),
      stock_movement: count(movements),
      stock_receipt_item: count(0),
      purchase_order_item: count(0),
      repair_order_part: count(0),
    };
    const prisma = {
      $transaction: (run: (client: typeof tx) => unknown) => run(tx),
    };
    return { tx, repository: new ProductVariantRepository(prisma as never) };
  }

  it('deactivates a variant with stock movements', async () => {
    const { tx, repository } = setup(2);
    await expect(
      repository.deactivateOrDelete('company-1', 'variant-1'),
    ).resolves.toEqual({ status: 'DEACTIVATED' });
    expect(tx.product_variant.delete).not.toHaveBeenCalled();
  });

  it('deletes a variant without history', async () => {
    const { repository } = setup(0);
    await expect(
      repository.deactivateOrDelete('company-1', 'variant-1'),
    ).resolves.toEqual({ status: 'DELETED' });
  });
});
