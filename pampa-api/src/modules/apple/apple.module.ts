import { Module } from '@nestjs/common';

import { AgentsModule } from '../agents/agents.module';
import { AiModule } from '../ai/ai.module';
import { SalesModule } from '../commercial/sales/sales.module';
import { ProductImageProcessorService } from '../catalog/products/images/product-image-processor.service';
import { ProductImageStorageService } from '../catalog/products/images/product-image-storage.service';
import { StockModule } from '../inventory/stock/stock.module';
import { AppleSummaryService } from './apple-summary.service';
import { AppleController } from './apple.controller';
import { DevicePhotosService } from './devices/device-photos.service';
import { DevicesController } from './devices/devices.controller';
import { DevicesService } from './devices/devices.service';
import { ExchangeRateController } from './exchange-rate/exchange-rate.controller';
import { ExchangeRateService } from './exchange-rate/exchange-rate.service';
import { ImeiAdminController } from './imei-checks/imei-admin.controller';
import { ImeiAdminService } from './imei-checks/imei-admin.service';
import { ImeiCheckConfigService } from './imei-checks/imei-check.config';
import { ImeiChecksController } from './imei-checks/imei-checks.controller';
import { ImeiChecksService } from './imei-checks/imei-checks.service';
import { ImeiQuotaService } from './imei-checks/imei-quota.service';
import {
  PublicRepairsController,
  RepairsController,
} from './repairs/repairs.controller';
import { RepairVoiceService } from './repairs/repair-voice.service';
import { RepairsService } from './repairs/repairs.service';
import {
  PublicWarrantiesController,
  WarrantiesController,
} from './warranties/warranties.controller';
import { WarrantiesService } from './warranties/warranties.service';

/** iPhone / Apple vertical: IMEI stock, USD rates, trade-ins, repairs, warranties. */
@Module({
  imports: [AgentsModule, AiModule, SalesModule, StockModule],
  controllers: [
    AppleController,
    DevicesController,
    ExchangeRateController,
    ImeiChecksController,
    ImeiAdminController,
    RepairsController,
    PublicRepairsController,
    WarrantiesController,
    PublicWarrantiesController,
  ],
  providers: [
    AppleSummaryService,
    DevicePhotosService,
    DevicesService,
    ProductImageProcessorService,
    ProductImageStorageService,
    ExchangeRateService,
    ImeiCheckConfigService,
    ImeiChecksService,
    ImeiQuotaService,
    ImeiAdminService,
    RepairVoiceService,
    RepairsService,
    WarrantiesService,
  ],
})
export class AppleModule {}
