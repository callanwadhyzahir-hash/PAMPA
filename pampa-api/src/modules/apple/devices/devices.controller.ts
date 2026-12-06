import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';

import { CurrentSecurityContext } from '../../auth/decorators/current-security-context.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import type { SecurityContext } from '../../auth/types/security-context';
import { APPLE_PERMISSIONS } from '../apple.permissions';
import { DevicesService } from './devices.service';
import {
  BulkCreateDevicesDto,
  ChangeDeviceStatusDto,
  CreateDeviceDto,
  UpdateDeviceDto,
} from './dto/device.dto';

@ApiTags('Apple')
@ApiCookieAuth('pampa_access')
@Controller('apple/devices')
export class DevicesController {
  constructor(private readonly service: DevicesService) {}

  @Get()
  @RequirePermissions(APPLE_PERMISSIONS.devicesRead)
  findAll(
    @CurrentSecurityContext() context: SecurityContext,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('condition') condition?: string,
  ) {
    return this.service.findAll(context, { status, search, condition });
  }

  @Get('lookup')
  @RequirePermissions(APPLE_PERMISSIONS.devicesRead)
  lookup(
    @CurrentSecurityContext() context: SecurityContext,
    @Query('q') term = '',
  ) {
    return this.service.lookup(context, term);
  }

  @Get(':id')
  @RequirePermissions(APPLE_PERMISSIONS.devicesRead)
  findOne(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(context, id);
  }

  @Post()
  @RequirePermissions(APPLE_PERMISSIONS.devicesManage)
  create(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() input: CreateDeviceDto,
  ) {
    return this.service.create(context, input);
  }

  @Post('bulk')
  @RequirePermissions(APPLE_PERMISSIONS.devicesManage)
  bulkCreate(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() input: BulkCreateDevicesDto,
  ) {
    return this.service.bulkCreate(context, input);
  }

  @Patch(':id')
  @RequirePermissions(APPLE_PERMISSIONS.devicesManage)
  update(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateDeviceDto,
  ) {
    return this.service.update(context, id, input);
  }

  @Post(':id/status')
  @RequirePermissions(APPLE_PERMISSIONS.devicesManage)
  changeStatus(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ChangeDeviceStatusDto,
  ) {
    return this.service.changeStatus(context, id, input);
  }

  @Delete(':id')
  @RequirePermissions(APPLE_PERMISSIONS.devicesManage)
  remove(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(context, id);
  }
}
