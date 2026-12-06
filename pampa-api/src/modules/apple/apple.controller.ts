import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, ValidateIf, ValidateNested, IsDefined } from 'class-validator';

import { Prisma } from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import { CurrentSecurityContext } from '../auth/decorators/current-security-context.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { AppleBusinessProfileDto } from '../auth/dto/register.dto';
import type { SecurityContext } from '../auth/types/security-context';
import {
  BUSINESS_VERTICALS,
  type BusinessVertical,
} from '../core/companies/business-profile';
import { AppleSummaryService } from './apple-summary.service';

export class UpdateBusinessProfileDto {
  @IsIn(BUSINESS_VERTICALS, { message: 'Elegí el rubro de tu negocio.' })
  businessVertical!: BusinessVertical;

  @ValidateIf(
    (dto: UpdateBusinessProfileDto) => dto.businessVertical === 'APPLE',
  )
  @IsDefined({ message: 'Completá las preguntas sobre tu negocio.' })
  @ValidateNested()
  @Type(() => AppleBusinessProfileDto)
  businessProfile?: AppleBusinessProfileDto;
}

@ApiTags('Apple')
@ApiCookieAuth('pampa_access')
@Controller()
export class AppleController {
  constructor(
    private readonly summaryService: AppleSummaryService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('apple/summary')
  @RequirePermissions('apple.devices.read')
  summary(@CurrentSecurityContext() context: SecurityContext) {
    return this.summaryService.summary(context);
  }

  /** Lets an existing company switch trade or re-answer the onboarding. */
  @Put('business-profile')
  @RequirePermissions('companies.update')
  async updateBusinessProfile(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() input: UpdateBusinessProfileDto,
  ) {
    const profile =
      input.businessVertical === 'APPLE' && input.businessProfile
        ? {
            activity: input.businessProfile.activity,
            salesChannel: input.businessProfile.salesChannel,
            acceptsTradeIns: input.businessProfile.acceptsTradeIns,
            priceCurrency: input.businessProfile.priceCurrency,
          }
        : null;
    const company = await this.prisma.company.update({
      where: { id: context.companyId },
      data: {
        business_vertical: input.businessVertical,
        business_profile: profile ?? Prisma.DbNull,
        updated_at: new Date(),
      },
      select: { business_vertical: true, business_profile: true },
    });
    return {
      businessVertical: company.business_vertical,
      businessProfile: company.business_profile,
    };
  }
}
