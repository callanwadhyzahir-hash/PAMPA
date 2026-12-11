import { Module } from '@nestjs/common';

import { SecurityAuditModule } from '../../auth/audit/security-audit.module';
import { StockReceiptsModule } from '../receipts/stock-receipts.module';
import { StockModule } from '../stock/stock.module';
import {
  PurchaseOrdersController,
  RepairPartRequestsController,
} from './purchase-orders.controller';
import { PurchaseOrdersService } from './purchase-orders.service';

@Module({
  imports: [SecurityAuditModule, StockModule, StockReceiptsModule],
  controllers: [PurchaseOrdersController, RepairPartRequestsController],
  providers: [PurchaseOrdersService],
})
export class PurchaseOrdersModule {}
