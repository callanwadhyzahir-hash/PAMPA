import { Module } from '@nestjs/common';

import { ProductImageProcessorService } from '../../catalog/products/images/product-image-processor.service';
import { ProductImageStorageService } from '../../catalog/products/images/product-image-storage.service';
import { CompaniesService } from './companies.service';
import { CompaniesController } from './companies.controller';
import { CompanyLogoService } from './company-logo.service';
import { CompanyRepository } from './repositories/company.repository';

@Module({
  controllers: [CompaniesController],
  providers: [
    CompaniesService,
    CompanyLogoService,
    CompanyRepository,
    ProductImageProcessorService,
    ProductImageStorageService,
  ],
})
export class CompaniesModule {}
