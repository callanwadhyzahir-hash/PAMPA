import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { CurrentSecurityContext } from '../../auth/decorators/current-security-context.decorator';
import { PlatformAdminGuard } from '../../auth/guards/platform-admin.guard';
import type { SecurityContext } from '../../auth/types/security-context';
import { ImeiAdminService } from './imei-admin.service';

export class AddImeiPackDto {
  @IsInt()
  @Min(1)
  @Max(10_000)
  quantity!: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class UpdateImeiQuotaDto {
  @IsInt()
  @Min(0)
  @Max(10_000)
  monthlyIncluded!: number;
}

/** Platform Admin: per-company IMEI verification allowance and prepaid packs. */
@ApiTags('PlatformAdmin - IMEI')
@ApiCookieAuth('pampa_access')
@UseGuards(PlatformAdminGuard)
@Controller('platform-admin/imei')
export class ImeiAdminController {
  constructor(private readonly service: ImeiAdminService) {}

  @Get('overview')
  overview() {
    return this.service.overview();
  }

  @Get('companies/:id')
  company(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.company(id);
  }

  @Patch('companies/:id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateImeiQuotaDto,
  ) {
    return this.service.setMonthlyIncluded(id, dto.monthlyIncluded);
  }

  @Post('companies/:id/packs')
  addPack(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddImeiPackDto,
  ) {
    return this.service.addPack(
      id,
      dto.quantity,
      dto.note?.trim() || null,
      context.userId,
    );
  }
}
