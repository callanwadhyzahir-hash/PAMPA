import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';

import { CurrentSecurityContext } from '../../auth/decorators/current-security-context.decorator';
import { RequireAnyPermission } from '../../auth/decorators/require-permissions.decorator';
import type { SecurityContext } from '../../auth/types/security-context';
import { STOCK_PERMISSIONS } from '../stock/stock.permissions';
import { CreateSupplierDto, UpdateSupplierDto } from './dto/supplier.dto';
import { SuppliersService } from './suppliers.service';

/** Whoever receives merchandise manages the suppliers it comes from. */
@ApiTags('Suppliers')
@ApiCookieAuth('pampa_access')
@Controller('suppliers')
@RequireAnyPermission(STOCK_PERMISSIONS.receive, STOCK_PERMISSIONS.adjust)
export class SuppliersController {
  constructor(private readonly service: SuppliersService) {}

  @Get()
  findAll(
    @CurrentSecurityContext() context: SecurityContext,
    @Query('search') search?: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.service.findAll(context, {
      search,
      includeInactive: includeInactive === 'true',
    });
  }

  @Post()
  create(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() input: CreateSupplierDto,
  ) {
    return this.service.create(context, input);
  }

  @Patch(':id')
  update(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateSupplierDto,
  ) {
    return this.service.update(context, id, input);
  }
}
