import { randomUUID } from 'node:crypto';

import { Injectable, NotFoundException } from '@nestjs/common';

import type { SecurityContext } from '../../auth/types/security-context';
import { ProductImageMissingFileError } from '../../catalog/products/images/product-image.errors';
import { ProductImageProcessorService } from '../../catalog/products/images/product-image-processor.service';
import { ProductImageStorageService } from '../../catalog/products/images/product-image-storage.service';
import { CompanyRepository } from './repositories/company.repository';

/**
 * Business logo, printed as the shop's signature on repair receipts. Reuses
 * the product image pipeline (WebP keeps the PNG transparency).
 */
@Injectable()
export class CompanyLogoService {
  constructor(
    private readonly companies: CompanyRepository,
    private readonly storage: ProductImageStorageService,
    private readonly processor: ProductImageProcessorService,
  ) {}

  async upload(
    context: SecurityContext,
    file: { mimetype: string; buffer: Buffer } | undefined,
  ) {
    if (!file) throw new ProductImageMissingFileError();
    const processed = await this.processor.process(file);
    const { companyId } = context;
    const uploaded = await this.storage.upload(
      `logos/${companyId}/${companyId}/${randomUUID()}.webp`,
      processed.buffer,
      processed.contentType,
    );
    try {
      return await this.replace(companyId, uploaded.url);
    } catch (error) {
      await this.storage.delete(uploaded.pathname);
      throw error;
    }
  }

  remove(context: SecurityContext) {
    return this.replace(context.companyId, null);
  }

  private async replace(companyId: string, url: string | null) {
    const previous = await this.companies.findCurrent(companyId);
    const company = await this.companies.setLogo(companyId, url);
    if (!company) throw new NotFoundException('Empresa no encontrada.');
    // Only files of this company: logo_url may hold an external address.
    const pathname = previous?.logo_url?.split('/media/')[1];
    if (pathname?.startsWith(`logos/${companyId}/`)) {
      await this.storage.delete(pathname);
    }
    return company;
  }
}
