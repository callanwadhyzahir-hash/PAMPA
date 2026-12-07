import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { AiModule } from '../ai/ai.module';
import { SecurityAuditModule } from '../auth/audit/security-audit.module';
import { AgentEngineService } from './agent-engine.service';
import { AgentRetentionService } from './agent-retention.service';
import { AgentsAdminController } from './agents-admin.controller';
import { AgentsAdminService } from './agents-admin.service';
import { AgentsRepository } from './agents.repository';
import { WhatsappWebhookController } from './whatsapp/whatsapp-webhook.controller';
import { WhatsappWebhookService } from './whatsapp/whatsapp-webhook.service';
import { WhatsappClient } from './whatsapp/whatsapp.client';
import { WhatsappConfigService } from './whatsapp/whatsapp.config';

/**
 * Conversational agents (PAMPA's own WhatsApp sales bot first). Every model
 * call goes through AiGatewayService.agentChat() — this module never touches
 * the OpenAI SDK. See docs/pampa-agents.md.
 */
@Module({
  imports: [ConfigModule, AiModule, SecurityAuditModule],
  controllers: [AgentsAdminController, WhatsappWebhookController],
  providers: [
    AgentsRepository,
    AgentEngineService,
    AgentsAdminService,
    AgentRetentionService,
    WhatsappConfigService,
    WhatsappClient,
    WhatsappWebhookService,
  ],
  exports: [AgentEngineService],
})
export class AgentsModule {}
