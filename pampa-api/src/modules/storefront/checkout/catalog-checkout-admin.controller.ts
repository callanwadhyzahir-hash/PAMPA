import { Body, Controller, Delete, Get, Optional, Put } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { SecurityAuditService } from '../../auth/audit/security-audit.service';
import { CurrentSecurityContext } from '../../auth/decorators/current-security-context.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import type { SecurityContext } from '../../auth/types/security-context';
import { CATALOG_PERMISSIONS } from '../../catalog/storefront/catalog.permissions';
import { CatalogCheckoutAdminService } from './catalog-checkout-admin.service';
import {
  ConnectEnviaDto,
  ConnectMercadoPagoDto,
  UpdateCheckoutSettingsDto,
} from './dto';

@ApiTags('Catalog')
@ApiCookieAuth('pampa_access')
@ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
@ApiForbiddenResponse({ description: 'Permiso insuficiente.' })
@Controller('catalog/checkout')
export class CatalogCheckoutAdminController {
  constructor(
    private readonly service: CatalogCheckoutAdminService,
    @Optional() private readonly audit?: SecurityAuditService,
  ) {}

  @Get()
  @RequirePermissions(CATALOG_PERMISSIONS.read)
  get(@CurrentSecurityContext() context: SecurityContext) {
    return this.service.get(context);
  }

  @Put()
  @RequirePermissions(CATALOG_PERMISSIONS.manage)
  update(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() input: UpdateCheckoutSettingsDto,
  ) {
    return this.service.update(context, input);
  }

  @Put('mercadopago')
  @RequirePermissions(CATALOG_PERMISSIONS.manage)
  async connectMercadoPago(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() input: ConnectMercadoPagoDto,
  ) {
    const result = await this.service.connectMercadoPago(context, input);
    await this.record(context, 'CATALOG_MERCADOPAGO_CONNECTED');
    return result;
  }

  @Delete('mercadopago')
  @RequirePermissions(CATALOG_PERMISSIONS.manage)
  async disconnectMercadoPago(
    @CurrentSecurityContext() context: SecurityContext,
  ) {
    const result = await this.service.disconnectMercadoPago(context);
    await this.record(context, 'CATALOG_MERCADOPAGO_DISCONNECTED');
    return result;
  }

  @Put('envia')
  @RequirePermissions(CATALOG_PERMISSIONS.manage)
  async connectEnvia(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() input: ConnectEnviaDto,
  ) {
    const result = await this.service.connectEnvia(context, input);
    await this.record(context, 'CATALOG_ENVIA_CONNECTED');
    return result;
  }

  @Delete('envia')
  @RequirePermissions(CATALOG_PERMISSIONS.manage)
  async disconnectEnvia(@CurrentSecurityContext() context: SecurityContext) {
    const result = await this.service.disconnectEnvia(context);
    await this.record(context, 'CATALOG_ENVIA_DISCONNECTED');
    return result;
  }

  private record(context: SecurityContext, eventType: string) {
    return this.audit?.record({
      companyId: context.companyId,
      actorUserId: context.userId,
      sessionId: context.sessionId,
      eventType,
      result: 'SUCCESS',
      metadata: {},
    });
  }
}
