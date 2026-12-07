import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';

import { PrismaService } from '../../../database/prisma.service';
import type { SecurityContext } from '../../auth/types/security-context';
import { ProductImageMissingFileError } from '../../catalog/products/images/product-image.errors';
import { ProductImageProcessorService } from '../../catalog/products/images/product-image-processor.service';
import { ProductImageStorageService } from '../../catalog/products/images/product-image-storage.service';

export const MAX_DEVICE_PHOTOS = 6;

export interface DevicePhoto {
  id: string;
  url: string;
  pathname: string;
}

/** Defensive read of the JSONB column: ignores malformed entries. */
export function parsePhotos(
  value: Prisma.JsonValue | null | undefined,
): DevicePhoto[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is DevicePhoto & Prisma.JsonObject =>
      !!item &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      typeof item.id === 'string' &&
      typeof item.url === 'string' &&
      typeof item.pathname === 'string',
  );
}

/**
 * Real photos of one unit (IMEI), taken by the seller. They take precedence
 * over the catalog image of the model/color. Reuses the product image
 * pipeline: sharp re-encodes to WebP, Netlify Blobs stores it.
 */
@Injectable()
export class DevicePhotosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ProductImageStorageService,
    private readonly processor: ProductImageProcessorService,
  ) {}

  async upload(
    context: SecurityContext,
    deviceId: string,
    file: { mimetype: string; buffer: Buffer } | undefined,
  ): Promise<{ photos: DevicePhoto[] }> {
    if (!file) throw new ProductImageMissingFileError();
    const current = await this.load(context, deviceId);
    if (current.length >= MAX_DEVICE_PHOTOS) {
      throw new BadRequestException(
        `Máximo ${MAX_DEVICE_PHOTOS} fotos por equipo.`,
      );
    }

    const processed = await this.processor.process(file);
    const pathname = `devices/${context.companyId}/${deviceId}/${randomUUID()}.webp`;
    const uploaded = await this.storage.upload(
      pathname,
      processed.buffer,
      processed.contentType,
    );

    // Re-read inside the transaction so two concurrent uploads don't drop
    // each other's photo.
    try {
      const photos = await this.prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<Array<{ photos: Prisma.JsonValue }>>`
          SELECT photos FROM device
          WHERE id = ${deviceId}::uuid AND company_id = ${context.companyId}::uuid
          FOR UPDATE`;
        if (!rows[0]) throw new NotFoundException('Equipo no encontrado.');
        const next = [
          ...parsePhotos(rows[0].photos),
          { id: randomUUID(), url: uploaded.url, pathname: uploaded.pathname },
        ];
        if (next.length > MAX_DEVICE_PHOTOS) {
          throw new BadRequestException(
            `Máximo ${MAX_DEVICE_PHOTOS} fotos por equipo.`,
          );
        }
        await tx.device.update({
          where: { id: deviceId },
          data: { photos: next as unknown as Prisma.InputJsonValue },
        });
        return next;
      });
      return { photos };
    } catch (error) {
      await this.storage.delete(uploaded.pathname);
      throw error;
    }
  }

  async remove(
    context: SecurityContext,
    deviceId: string,
    photoId: string,
  ): Promise<{ photos: DevicePhoto[] }> {
    const { photos, removed } = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ photos: Prisma.JsonValue }>>`
        SELECT photos FROM device
        WHERE id = ${deviceId}::uuid AND company_id = ${context.companyId}::uuid
        FOR UPDATE`;
      if (!rows[0]) throw new NotFoundException('Equipo no encontrado.');
      const current = parsePhotos(rows[0].photos);
      const target = current.find((photo) => photo.id === photoId);
      if (!target) throw new NotFoundException('Foto no encontrada.');
      const next = current.filter((photo) => photo.id !== photoId);
      await tx.device.update({
        where: { id: deviceId },
        data: { photos: next as unknown as Prisma.InputJsonValue },
      });
      return { photos: next, removed: target };
    });
    await this.storage.delete(removed.pathname);
    return { photos };
  }

  /** Best-effort blob cleanup when a device is deleted. */
  async purge(photos: Prisma.JsonValue | null | undefined): Promise<void> {
    await Promise.all(
      parsePhotos(photos).map((photo) => this.storage.delete(photo.pathname)),
    );
  }

  private async load(context: SecurityContext, deviceId: string) {
    const device = await this.prisma.device.findFirst({
      where: { id: deviceId, company_id: context.companyId },
      select: { photos: true },
    });
    if (!device) throw new NotFoundException('Equipo no encontrado.');
    return parsePhotos(device.photos);
  }
}
