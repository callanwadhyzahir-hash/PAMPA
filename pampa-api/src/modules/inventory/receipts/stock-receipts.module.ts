import { Module } from '@nestjs/common';

import { SecurityAuditModule } from '../../auth/audit/security-audit.module';
import { ProductImageProcessorService } from '../../catalog/products/images/product-image-processor.service';
import { ProductImageStorageService } from '../../catalog/products/images/product-image-storage.service';
import { StockModule } from '../stock/stock.module';
import { StockReceiptsController } from './stock-receipts.controller';
import { StockReceiptsService } from './stock-receipts.service';

@Module({
  imports: [SecurityAuditModule, StockModule],
  controllers: [StockReceiptsController],
  providers: [
    StockReceiptsService,
    ProductImageStorageService,
    ProductImageProcessorService,
  ],
  exports: [StockReceiptsService],
})
export class StockReceiptsModule {}
