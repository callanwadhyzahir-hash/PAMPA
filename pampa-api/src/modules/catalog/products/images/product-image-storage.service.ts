import { randomUUID } from 'node:crypto';

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { ProductImageStorageNotConfiguredError } from './product-image.errors';

export interface StoredProductImage {
  url: string;
  pathname: string;
}

/**
 * Stores product images in Netlify Blobs through the frontend's `/media`
 * route (same hosting as the site). The API authenticates with a shared
 * secret (MEDIA_UPLOAD_SECRET) and never holds a Netlify account token.
 *
 * Never crashes boot when unconfigured — callers get an explicit
 * IMAGE_STORAGE_NOT_CONFIGURED instead of a 500, and the rest of the ERP
 * keeps working.
 */
@Injectable()
export class ProductImageStorageService {
  private readonly logger = new Logger(ProductImageStorageService.name);
  private readonly baseUrl?: string;
  private readonly secret?: string;

  constructor(config: ConfigService) {
    this.baseUrl =
      (config.get<string>('MEDIA_BASE_URL') || '').replace(/\/$/, '') ||
      undefined;
    this.secret = config.get<string>('MEDIA_UPLOAD_SECRET') || undefined;
  }

  get configured(): boolean {
    return Boolean(this.baseUrl && this.secret);
  }

  buildPathname(companyId: string, productId: string): string {
    return `products/${companyId}/${productId}/${randomUUID()}.webp`;
  }

  async upload(
    pathname: string,
    body: Buffer,
    contentType: string,
  ): Promise<StoredProductImage> {
    if (!this.configured) throw new ProductImageStorageNotConfiguredError();
    const url = `${this.baseUrl}/media/${pathname}`;
    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
        'x-media-secret': this.secret!,
      },
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      throw new Error(`Image upload failed with status ${response.status}`);
    }
    return { url, pathname };
  }

  /** Best-effort cleanup: an orphaned image is a cost/tidiness issue, never a
   * reason to fail a request that already succeeded at the DB level. */
  async delete(pathname: string): Promise<void> {
    if (!this.configured) return;
    try {
      await fetch(`${this.baseUrl}/media/${pathname}`, {
        method: 'DELETE',
        headers: { 'x-media-secret': this.secret! },
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      this.logger.warn(`Image delete failed: ${(error as Error).message}`);
    }
  }
}
