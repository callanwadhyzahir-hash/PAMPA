import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../database/prisma.service';
import { AiGatewayService } from '../../ai/gateway/ai-gateway.service';
import type { RepairIntakeAudio } from '../../ai/gateway/repair-intake.types';
import type { SecurityContext } from '../../auth/types/security-context';

/** Turns a dictation into intake fields. It never creates the order. */
@Injectable()
export class RepairVoiceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: AiGatewayService,
  ) {}

  async extract(context: SecurityContext, audio: RepairIntakeAudio) {
    const company = await this.prisma.company.findUnique({
      where: { id: context.companyId },
      select: { business_vertical: true },
    });
    return this.gateway.extractRepairIntake(context, {
      audio,
      isApple: company?.business_vertical === 'APPLE',
    });
  }
}
