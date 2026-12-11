import {
  Body,
  Controller,
  Delete,
  Get,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';

import { APPLE_PERMISSIONS } from '../../apple/apple.permissions';
import { SecurityAuditService } from '../../auth/audit/security-audit.service';
import { CurrentSecurityContext } from '../../auth/decorators/current-security-context.decorator';
import {
  RequireAnyPermission,
  RequirePermissions,
} from '../../auth/decorators/require-permissions.decorator';
import type { SecurityContext } from '../../auth/types/security-context';
import { STOCK_PERMISSIONS } from '../stock/stock.permissions';
import {
  CreatePartRequestDto,
  CreatePurchaseOrderDto,
  ReceivePurchaseOrderDto,
} from './dto/purchase-order.dto';
import { PurchaseOrdersService } from './purchase-orders.service';

/** Ordering and receiving belong to whoever brings merchandise in. */
@ApiTags('Purchase orders')
@ApiCookieAuth('pampa_access')
@Controller('purchase-orders')
@RequireAnyPermission(STOCK_PERMISSIONS.receive, STOCK_PERMISSIONS.adjust)
export class PurchaseOrdersController {
  constructor(
    private readonly service: PurchaseOrdersService,
    @Optional() private readonly audit?: SecurityAuditService,
  ) {}

  @Get('suggestions')
  suggestions(@CurrentSecurityContext() context: SecurityContext) {
    return this.service.suggestions(context);
  }

  @Get()
  findAll(
    @CurrentSecurityContext() context: SecurityContext,
    @Query('status') status?: string,
  ) {
    return this.service.findAll(context, { status });
  }

  @Get(':id')
  findOne(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(context, id);
  }

  @Post()
  async create(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() input: CreatePurchaseOrderDto,
  ) {
    const order = await this.service.create(context, input);
    await this.record(context, 'PURCHASE_ORDER_CREATED', order.id, order.code);
    return order;
  }

  @Post(':id/sent')
  markSent(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.markSent(context, id);
  }

  @Post(':id/receive')
  async receive(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ReceivePurchaseOrderDto,
  ) {
    const result = await this.service.receive(context, id, input);
    await this.record(
      context,
      'PURCHASE_ORDER_RECEIVED',
      id,
      result.order.code,
    );
    return result;
  }

  @Post(':id/cancel')
  async cancel(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const order = await this.service.cancel(context, id);
    await this.record(context, 'PURCHASE_ORDER_CANCELLED', id, order.code);
    return order;
  }

  private async record(
    context: SecurityContext,
    eventType: string,
    orderId: string,
    code: string,
  ) {
    await this.audit?.record({
      companyId: context.companyId,
      actorUserId: context.userId,
      sessionId: context.sessionId,
      eventType,
      result: 'SUCCESS',
      metadata: { orderId, code },
    });
  }
}

/** Technicians (and front desk) note the parts a repair is waiting for. */
@ApiTags('Repairs')
@ApiCookieAuth('pampa_access')
@Controller('apple/repairs/:repairId/part-requests')
export class RepairPartRequestsController {
  constructor(private readonly service: PurchaseOrdersService) {}

  @Post()
  @RequirePermissions(APPLE_PERMISSIONS.repairsManage)
  create(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('repairId', ParseUUIDPipe) repairId: string,
    @Body() input: CreatePartRequestDto,
  ) {
    return this.service.createPartRequest(context, repairId, input);
  }

  @Delete(':requestId')
  @RequirePermissions(APPLE_PERMISSIONS.repairsManage)
  cancel(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('repairId', ParseUUIDPipe) repairId: string,
    @Param('requestId', ParseUUIDPipe) requestId: string,
  ) {
    return this.service.cancelPartRequest(context, repairId, requestId);
  }
}
