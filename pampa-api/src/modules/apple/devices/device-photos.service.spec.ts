import { BadRequestException } from '@nestjs/common';

import { DevicePhotosService, parsePhotos } from './device-photos.service';

const context = { companyId: 'c1', userId: 'u1', sessionId: 's1' } as never;
const photo = (id: string) => ({
  id,
  url: `https://x/${id}`,
  pathname: `devices/${id}.webp`,
});

describe('parsePhotos', () => {
  it('keeps well-formed entries and drops anything else', () => {
    expect(parsePhotos([photo('a'), { id: 1 }, null, 'x'] as never)).toEqual([
      photo('a'),
    ]);
    expect(parsePhotos(null)).toEqual([]);
    expect(parsePhotos({})).toEqual([]);
  });
});

describe('DevicePhotosService', () => {
  const storage = { upload: jest.fn(), delete: jest.fn() };
  const processor = { process: jest.fn() };

  beforeEach(() => jest.clearAllMocks());

  it('rejects a 7th photo before touching storage', async () => {
    const prisma = {
      device: {
        findFirst: jest.fn().mockResolvedValue({
          photos: ['1', '2', '3', '4', '5', '6'].map(photo),
        }),
      },
    };
    const service = new DevicePhotosService(
      prisma as never,
      storage as never,
      processor,
    );
    await expect(
      service.upload(context, 'd1', {
        mimetype: 'image/png',
        buffer: Buffer.from('x'),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('removes the blob when the DB write fails', async () => {
    processor.process.mockResolvedValue({
      buffer: Buffer.from('w'),
      contentType: 'image/webp',
    });
    storage.upload.mockResolvedValue({
      url: 'https://x/new',
      pathname: 'devices/new.webp',
    });
    const prisma = {
      device: { findFirst: jest.fn().mockResolvedValue({ photos: [] }) },
      $transaction: jest.fn().mockRejectedValue(new Error('db down')),
    };
    const service = new DevicePhotosService(
      prisma as never,
      storage as never,
      processor,
    );
    await expect(
      service.upload(context, 'd1', {
        mimetype: 'image/png',
        buffer: Buffer.from('x'),
      }),
    ).rejects.toThrow('db down');
    expect(storage.delete).toHaveBeenCalledWith('devices/new.webp');
  });
});
