import { Module } from '@nestjs/common';

import { SalesModule } from '../commercial/sales/sales.module';
import { StockModule } from '../inventory/stock/stock.module';
import { AppleSummaryService } from './apple-summary.service';
import { AppleController } from './apple.controller';
import { DevicesController } from './devices/devices.controller';
import { DevicesService } from './devices/devices.service';
import { ExchangeRateController } from './exchange-rate/exchange-rate.controller';
import { ExchangeRateService } from './exchange-rate/exchange-rate.service';
import {
  PublicRepairsController,
  RepairsController,
} from './repairs/repairs.controller';
import { RepairsService } from './repairs/repairs.service';

/** iPhone / Apple vertical: IMEI stock, USD rates, trade-ins, repairs. */
@Module({
  imports: [SalesModule, StockModule],
  controllers: [
    AppleController,
    DevicesController,
    ExchangeRateController,
    RepairsController,
    PublicRepairsController,
  ],
  providers: [
    AppleSummaryService,
    DevicesService,
    ExchangeRateService,
    RepairsService,
  ],
})
export class AppleModule {}
