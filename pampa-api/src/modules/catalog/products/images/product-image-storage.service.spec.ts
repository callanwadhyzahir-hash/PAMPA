import type { ConfigService } from '@nestjs/config';

import { ProductImageStorageNotConfiguredError } from './product-image.errors';
import { ProductImageStorageService } from './product-image-storage.service';

const SECRET = 's'.repeat(64);

function configWith(values: Record<string, string | undefined>): ConfigService {
  return {
    get: jest.fn((key: string) => values[key]),
  } as unknown as ConfigService;
}

describe('ProductImageStorageService', () => {
  const fetchMock = jest.fn();
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = fetchMock as unknown as typeof fetch;
  });
  afterEach(() => {
    jest.clearAllMocks();
    global.fetch = originalFetch;
  });

  describe('without media storage configured', () => {
    const service = new ProductImageStorageService(configWith({}));

    it('reports configured=false', () => {
      expect(service.configured).toBe(false);
    });

    it('throws IMAGE_STORAGE_NOT_CONFIGURED on upload without calling the network', async () => {
      await expect(
        service.upload('products/a/b/c.webp', Buffer.from('x'), 'image/webp'),
      ).rejects.toBeInstanceOf(ProductImageStorageNotConfiguredError);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('no-ops on delete instead of throwing', async () => {
      await expect(
        service.delete('products/a/b/c.webp'),
      ).resolves.toBeUndefined();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('with media storage configured', () => {
    const service = new ProductImageStorageService(
      configWith({
        MEDIA_BASE_URL: 'https://pampa.example/',
        MEDIA_UPLOAD_SECRET: SECRET,
      }),
    );

    it('PUTs the image to /media with the shared secret and returns its public URL', async () => {
      fetchMock.mockResolvedValue({ ok: true, status: 200 });

      const result = await service.upload(
        'products/a/b/c.webp',
        Buffer.from('x'),
        'image/webp',
      );

      expect(fetchMock).toHaveBeenCalledWith(
        'https://pampa.example/media/products/a/b/c.webp',
        expect.objectContaining({
          method: 'PUT',
          headers: expect.objectContaining({
            'Content-Type': 'image/webp',
            'x-media-secret': SECRET,
          }),
        }),
      );
      expect(result).toEqual({
        url: 'https://pampa.example/media/products/a/b/c.webp',
        pathname: 'products/a/b/c.webp',
      });
    });

    it('fails the upload when the media endpoint rejects it', async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 401 });
      await expect(
        service.upload('products/a/b/c.webp', Buffer.from('x'), 'image/webp'),
      ).rejects.toThrow('401');
    });

    it('swallows delete failures instead of throwing (best-effort cleanup)', async () => {
      fetchMock.mockRejectedValue(new Error('network error'));
      await expect(
        service.delete('products/a/b/c.webp'),
      ).resolves.toBeUndefined();
    });

    it('builds a pathname namespaced by company and product', () => {
      const pathname = service.buildPathname('company-a', 'product-b');
      expect(pathname).toMatch(
        /^products\/company-a\/product-b\/[0-9a-f-]{36}\.webp$/,
      );
    });
  });
});
