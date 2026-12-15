import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

import { CurrentSecurityContext } from '../../auth/decorators/current-security-context.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import type { SecurityContext } from '../../auth/types/security-context';
import { APPLE_PERMISSIONS } from '../apple.permissions';
import { ImeiChecksService } from './imei-checks.service';

export class CreateImeiCheckDto {
  @IsString()
  @MaxLength(32)
  imei!: string;

  /** Also check Apple "Find My" (iCloud lock). */
  @IsOptional()
  @IsBoolean()
  apple?: boolean;
}

/** Stolen/blacklist IMEI checks (paid provider) shared by the Apple and Android verticals. */
@ApiTags('Apple')
@ApiCookieAuth('pampa_access')
@Controller('apple/imei-checks')
export class ImeiChecksController {
  constructor(private readonly service: ImeiChecksService) {}

  @Get('settings')
  @RequirePermissions(APPLE_PERMISSIONS.devicesRead)
  settings(@CurrentSecurityContext() context: SecurityContext) {
    return this.service.settings(context);
  }

  @Get()
  @RequirePermissions(APPLE_PERMISSIONS.devicesRead)
  history(@CurrentSecurityContext() context: SecurityContext) {
    return this.service.history(context);
  }

  @Post()
  @RequirePermissions(APPLE_PERMISSIONS.devicesRead)
  check(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() dto: CreateImeiCheckDto,
  ) {
    return this.service.check(context, dto.imei, dto.apple === true);
  }
}
