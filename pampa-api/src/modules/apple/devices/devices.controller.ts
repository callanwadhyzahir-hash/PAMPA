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
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';

import { CurrentSecurityContext } from '../../auth/decorators/current-security-context.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import type { SecurityContext } from '../../auth/types/security-context';
import { ProductImageUploadExceptionFilter } from '../../catalog/products/images/product-image-upload.filter';
import { APPLE_PERMISSIONS } from '../apple.permissions';
import { DevicePhotosService } from './device-photos.service';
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
  constructor(
    private readonly service: DevicesService,
    private readonly photos: DevicePhotosService,
  ) {}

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

  @Get('tac/:imei')
  @RequirePermissions(APPLE_PERMISSIONS.devicesRead)
  tacHint(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('imei') imei: string,
  ) {
    return this.service.tacHint(context, imei);
  }

  @Get('register')
  @RequirePermissions(APPLE_PERMISSIONS.devicesRead)
  intakeRegister(
    @CurrentSecurityContext() context: SecurityContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.intakeRegister(context, { from, to });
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
  async remove(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const { photos } = await this.service.remove(context, id);
    await this.photos.purge(photos);
    return { deleted: true };
  }

  @Post(':id/photos')
  @RequirePermissions(APPLE_PERMISSIONS.devicesManage)
  @UseFilters(ProductImageUploadExceptionFilter)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  uploadPhoto(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.photos.upload(context, id, file);
  }

  @Delete(':id/photos/:photoId')
  @RequirePermissions(APPLE_PERMISSIONS.devicesManage)
  removePhoto(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
  ) {
    return this.photos.remove(context, id, photoId);
  }
}
