import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsNumber, IsOptional, Max, Min } from 'class-validator';

import { CurrentSecurityContext } from '../../auth/decorators/current-security-context.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import type { SecurityContext } from '../../auth/types/security-context';
import { APPLE_PERMISSIONS } from '../apple.permissions';
import { ExchangeRateService } from './exchange-rate.service';

export class SetExchangeRateDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(1_000_000)
  rate!: number;

  @IsOptional()
  @IsIn([
    'MANUAL',
    'OFICIAL',
    'BLUE',
    'BOLSA',
    'CONTADOCONLIQUI',
    'TARJETA',
    'CRIPTO',
  ])
  source?: string;
}

@ApiTags('Apple')
@ApiCookieAuth('pampa_access')
@Controller('apple/exchange-rate')
export class ExchangeRateController {
  constructor(private readonly service: ExchangeRateService) {}

  @Get()
  @RequirePermissions(APPLE_PERMISSIONS.devicesRead)
  current(@CurrentSecurityContext() context: SecurityContext) {
    return this.service.current(context);
  }

  @Get('market')
  @RequirePermissions(APPLE_PERMISSIONS.devicesRead)
  market() {
    return this.service.market();
  }

  @Post()
  @RequirePermissions(APPLE_PERMISSIONS.exchangeRateManage)
  set(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() input: SetExchangeRateDto,
  ) {
    return this.service.set(context, input.rate, input.source ?? 'MANUAL');
  }
}
