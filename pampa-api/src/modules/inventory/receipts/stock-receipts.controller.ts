import {
  Body,
  Controller,
  Get,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';

import { SecurityAuditService } from '../../auth/audit/security-audit.service';
import { CurrentSecurityContext } from '../../auth/decorators/current-security-context.decorator';
import {
  RequireAnyPermission,
  RequirePermissions,
} from '../../auth/decorators/require-permissions.decorator';
import type { SecurityContext } from '../../auth/types/security-context';
import { ProductImageUploadExceptionFilter } from '../../catalog/products/images/product-image-upload.filter';
import { STOCK_PERMISSIONS } from '../stock/stock.permissions';
import {
  CreateStockReceiptDto,
  VoidStockReceiptDto,
} from './dto/stock-receipt.dto';
import { StockReceiptsService } from './stock-receipts.service';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

@ApiTags('Stock receipts')
@ApiCookieAuth('pampa_access')
@Controller('stock-receipts')
export class StockReceiptsController {
  constructor(
    private readonly service: StockReceiptsService,
    @Optional() private readonly audit?: SecurityAuditService,
  ) {}

  @Get()
  @RequireAnyPermission(
    STOCK_PERMISSIONS.receive,
    STOCK_PERMISSIONS.adjust,
    STOCK_PERMISSIONS.movementsRead,
  )
  findAll(
    @CurrentSecurityContext() context: SecurityContext,
    @Query('search') search?: string,
    @Query('supplierId') supplierId?: string,
    @Query('status') status?: string,
  ) {
    return this.service.findAll(context, { search, supplierId, status });
  }

  @Get(':id')
  @RequireAnyPermission(
    STOCK_PERMISSIONS.receive,
    STOCK_PERMISSIONS.adjust,
    STOCK_PERMISSIONS.movementsRead,
  )
  findOne(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(context, id);
  }

  @Post()
  @RequireAnyPermission(STOCK_PERMISSIONS.receive, STOCK_PERMISSIONS.adjust)
  async create(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() input: CreateStockReceiptDto,
  ) {
    const receipt = await this.service.create(context, input);
    await this.record(context, 'STOCK_RECEIPT_CREATED', {
      receiptId: receipt.id,
      code: receipt.code,
      items: receipt.items.length,
    });
    return receipt;
  }

  /** Undoing an intake lowers stock, so it needs stock.adjust. */
  @Post(':id/void')
  @RequirePermissions(STOCK_PERMISSIONS.adjust)
  async void(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: VoidStockReceiptDto,
  ) {
    const receipt = await this.service.void(context, id, input.reason);
    await this.record(context, 'STOCK_RECEIPT_VOIDED', {
      receiptId: receipt.id,
      code: receipt.code,
    });
    return receipt;
  }

  @Post(':id/attachment')
  @RequireAnyPermission(STOCK_PERMISSIONS.receive, STOCK_PERMISSIONS.adjust)
  @UseFilters(ProductImageUploadExceptionFilter)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_FILE_SIZE_BYTES } }),
  )
  uploadAttachment(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.service.uploadAttachment(context, id, file);
  }

  private async record(
    context: SecurityContext,
    eventType: string,
    metadata: Record<string, string | number>,
  ) {
    await this.audit?.record({
      companyId: context.companyId,
      actorUserId: context.userId,
      sessionId: context.sessionId,
      eventType,
      result: 'SUCCESS',
      metadata,
    });
  }
}
