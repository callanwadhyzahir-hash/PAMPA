import { Module } from '@nestjs/common';

import { AiModule } from '../ai/ai.module';
import { SecurityAuditModule } from '../auth/audit/security-audit.module';
import { AgentEngineService } from './agent-engine.service';
import { AgentsAdminController } from './agents-admin.controller';
import { AgentsAdminService } from './agents-admin.service';
import { AgentsRepository } from './agents.repository';

/**
 * Conversational agents (PAMPA's own WhatsApp sales bot first). Every model
 * call goes through AiGatewayService.agentChat() — this module never touches
 * the OpenAI SDK. See docs/pampa-agents.md.
 */
@Module({
  imports: [AiModule, SecurityAuditModule],
  controllers: [AgentsAdminController],
  providers: [AgentsRepository, AgentEngineService, AgentsAdminService],
  exports: [AgentEngineService],
})
export class AgentsModule {}
