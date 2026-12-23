import {
  Body,
  Controller,
  Delete,
  Get,
  Optional,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { SecurityAuditService } from '../../auth/audit/security-audit.service';
import { CurrentSecurityContext } from '../../auth/decorators/current-security-context.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import type { SecurityContext } from '../../auth/types/security-context';
import { CreateProductDto } from './dto/create-product.dto';
import { ProductQueryDto } from './dto/product-query.dto';
import { SetCatalogVisibilityDto } from './dto/set-catalog-visibility.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductImageStorageService } from './images/product-image-storage.service';
import { PRODUCT_PERMISSIONS } from './product.permissions';
import { ProductsService } from './products.service';
import { CATALOG_PERMISSIONS } from '../storefront/catalog.permissions';

@ApiTags('Products')
@ApiCookieAuth('pampa_access')
@ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
@ApiForbiddenResponse({ description: 'Permiso insuficiente.' })
@ApiNotFoundResponse({ description: 'Producto no encontrado en la empresa.' })
@Controller('products')
export class ProductsController {
  constructor(
    private readonly service: ProductsService,
    @Optional() private readonly audit?: SecurityAuditService,
    @Optional() private readonly imageStorage?: ProductImageStorageService,
  ) {}

  @Get()
  @RequirePermissions(PRODUCT_PERMISSIONS.read)
  findAll(
    @CurrentSecurityContext() context: SecurityContext,
    @Query() query: ProductQueryDto,
  ) {
    return this.service.findAll(context, query);
  }

  @Get('insights')
  @RequirePermissions(PRODUCT_PERMISSIONS.read)
  insights(@CurrentSecurityContext() context: SecurityContext) {
    return this.service.insights(context);
  }

  @Get('case-models')
  @RequirePermissions(PRODUCT_PERMISSIONS.read)
  caseModels(@CurrentSecurityContext() context: SecurityContext) {
    return this.service.caseModels(context);
  }

  @Get('barcode/:barcode')
  @RequirePermissions(PRODUCT_PERMISSIONS.read)
  findByBarcode(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('barcode') barcode: string,
  ) {
    return this.service.findByBarcode(context, barcode);
  }

  @Post('barcode/generate')
  @RequirePermissions(PRODUCT_PERMISSIONS.create)
  generateBarcode(@CurrentSecurityContext() context: SecurityContext) {
    return this.service.generateBarcode(context);
  }

  @Patch('catalog-visibility')
  @RequirePermissions(CATALOG_PERMISSIONS.manage)
  async setCatalogVisibility(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() input: SetCatalogVisibilityDto,
  ) {
    const result = await this.service.setCatalogVisibility(
      context,
      input.productIds,
      input.visible,
    );
    await this.record(
      context,
      input.visible ? 'PRODUCT_CATALOG_PUBLISHED' : 'PRODUCT_CATALOG_HIDDEN',
      input.productIds.join(','),
    );
    return result;
  }

  @Get(':id/stock')
  @RequirePermissions(PRODUCT_PERMISSIONS.stockRead)
  findStock(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findStock(context, id);
  }

  @Get(':id/movements')
  @RequirePermissions(PRODUCT_PERMISSIONS.movementsRead)
  findMovements(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findMovements(context, id);
  }

  @Get(':id')
  @RequirePermissions(PRODUCT_PERMISSIONS.read)
  findOne(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(context, id);
  }

  @Post()
  @RequirePermissions(PRODUCT_PERMISSIONS.create)
  async create(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() input: CreateProductDto,
  ) {
    const product = await this.service.create(context, input);
    await this.record(context, 'PRODUCT_CREATED', product.id);
    return product;
  }

  @Patch(':id')
  @RequirePermissions(PRODUCT_PERMISSIONS.update)
  async update(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateProductDto,
  ) {
    const product = await this.service.update(context, id, input);
    await this.record(context, 'PRODUCT_UPDATED', id);
    return product;
  }

  @Delete(':id/permanent')
  @RequirePermissions(PRODUCT_PERMISSIONS.delete)
  async deletePermanently(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const { imagePathname } = await this.service.deletePermanently(context, id);
    if (imagePathname) await this.imageStorage?.delete(imagePathname);
    await this.record(context, 'PRODUCT_DELETED', id);
    return { id, deleted: true };
  }

  @Delete(':id')
  @RequirePermissions(PRODUCT_PERMISSIONS.delete)
  async deactivate(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const product = await this.service.deactivate(context, id);
    await this.record(context, 'PRODUCT_DEACTIVATED', id);
    return product;
  }

  private record(
    context: SecurityContext,
    eventType: string,
    productId: string,
  ) {
    return this.audit?.record({
      companyId: context.companyId,
      actorUserId: context.userId,
      sessionId: context.sessionId,
      eventType,
      result: 'SUCCESS',
      metadata: { productId },
    });
  }
}
