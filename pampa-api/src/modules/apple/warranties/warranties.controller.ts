import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDefined,
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

import { CurrentSecurityContext } from '../../auth/decorators/current-security-context.decorator';
import { Public } from '../../auth/decorators/public.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import type { SecurityContext } from '../../auth/types/security-context';
import { APPLE_PERMISSIONS } from '../apple.permissions';
import { WarrantiesService } from './warranties.service';

class WarrantyDaysDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(3650) NEW_SEALED!: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(3650) NEW_OPEN!: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(3650) USED!: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(3650) REFURBISHED!: number;
}

export class UpdateWarrantySettingsDto {
  @IsDefined()
  @ValidateNested()
  @Type(() => WarrantyDaysDto)
  days!: WarrantyDaysDto;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(20)
  @MaxLength(6000)
  terms!: string;
}

@ApiTags('Apple')
@ApiCookieAuth('pampa_access')
@Controller('apple/warranties')
export class WarrantiesController {
  constructor(private readonly service: WarrantiesService) {}

  @Get()
  @RequirePermissions(APPLE_PERMISSIONS.devicesRead)
  findAll(
    @CurrentSecurityContext() context: SecurityContext,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('saleId') saleId?: string,
    @Query('deviceId') deviceId?: string,
  ) {
    return this.service.findAll(context, { status, search, saleId, deviceId });
  }

  @Get('settings')
  @RequirePermissions(APPLE_PERMISSIONS.devicesRead)
  getSettings(@CurrentSecurityContext() context: SecurityContext) {
    return this.service.getSettings(context);
  }

  @Put('settings')
  @RequirePermissions('companies.update')
  updateSettings(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() input: UpdateWarrantySettingsDto,
  ) {
    return this.service.updateSettings(context, input);
  }

  @Get(':id')
  @RequirePermissions(APPLE_PERMISSIONS.devicesRead)
  findOne(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(context, id);
  }
}

@ApiTags('Apple')
@Public()
@Controller('public/warranties')
export class PublicWarrantiesController {
  constructor(private readonly service: WarrantiesService) {}

  @Get(':token')
  find(@Param('token') token: string) {
    return this.service.findPublic(token.slice(0, 64));
  }
}
