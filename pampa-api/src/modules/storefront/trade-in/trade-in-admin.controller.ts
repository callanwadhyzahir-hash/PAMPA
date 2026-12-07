import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';

import { CurrentSecurityContext } from '../../auth/decorators/current-security-context.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import type { SecurityContext } from '../../auth/types/security-context';
import { CATALOG_PERMISSIONS } from '../../catalog/storefront/catalog.permissions';
import { StorefrontTradeInService } from './storefront-trade-in.service';
import { UpdateTradeInSettingsDto } from './trade-in.dto';

@ApiTags('Catalog')
@ApiCookieAuth('pampa_access')
@Controller('catalog/trade-in')
export class TradeInAdminController {
  constructor(private readonly service: StorefrontTradeInService) {}

  @Get()
  @RequirePermissions(CATALOG_PERMISSIONS.read)
  get(@CurrentSecurityContext() context: SecurityContext) {
    return this.service.getSettings(context);
  }

  @Put()
  @RequirePermissions(CATALOG_PERMISSIONS.manage)
  update(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() input: UpdateTradeInSettingsDto,
  ) {
    return this.service.updateSettings(context, input);
  }
}
