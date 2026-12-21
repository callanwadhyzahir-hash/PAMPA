import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { AiModule } from '../ai/ai.module';
import { SecurityAuditModule } from '../auth/audit/security-audit.module';
import { StorefrontModule } from '../storefront/storefront.module';
import { AgentCatalogService } from './agent-catalog.service';
import { AgentOrderService } from './agent-order.service';
import { AgentEngineService } from './agent-engine.service';
import { AgentRetentionService } from './agent-retention.service';
import { AgentsAdminController } from './agents-admin.controller';
import { AgentsAdminService } from './agents-admin.service';
import { AgentsRepository } from './agents.repository';
import { AgentsInboxController } from './inbox/agents-inbox.controller';
import { AgentsInboxService } from './inbox/agents-inbox.service';
import { AgentSecretCipher } from './whatsapp/agent-secret-cipher';
import { WhatsappCredentialsService } from './whatsapp/whatsapp-credentials.service';
import { WhatsappWebhookController } from './whatsapp/whatsapp-webhook.controller';
import { AgentAlertService } from './whatsapp/agent-alert.service';
import { AgentDemoRouter } from './whatsapp/agent-demo-router';
import { RepairNoticeService } from './whatsapp/repair-notice.service';
import { WhatsappWebhookService } from './whatsapp/whatsapp-webhook.service';
import { WhatsappClient } from './whatsapp/whatsapp.client';
import { WhatsappConfigService } from './whatsapp/whatsapp.config';

/**
 * Conversational agents (PAMPA's own WhatsApp sales bot first). Every model
 * call goes through AiGatewayService.agentChat() — this module never touches
 * the OpenAI SDK. See docs/pampa-agents.md.
 */
@Module({
  imports: [ConfigModule, AiModule, SecurityAuditModule, StorefrontModule],
  controllers: [
    AgentsAdminController,
    AgentsInboxController,
    WhatsappWebhookController,
  ],
  providers: [
    AgentsRepository,
    AgentCatalogService,
    AgentOrderService,
    AgentEngineService,
    AgentsInboxService,
    AgentSecretCipher,
    WhatsappCredentialsService,
    AgentsAdminService,
    AgentRetentionService,
    WhatsappConfigService,
    WhatsappClient,
    WhatsappWebhookService,
    AgentAlertService,
    AgentDemoRouter,
    RepairNoticeService,
  ],
  exports: [AgentEngineService, RepairNoticeService],
})
export class AgentsModule {}
