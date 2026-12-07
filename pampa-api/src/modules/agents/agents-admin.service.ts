import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { SecurityAuditService } from '../auth/audit/security-audit.service';
import type { SecurityContext } from '../auth/types/security-context';
import { AgentEngineService } from './agent-engine.service';
import {
  PAMPA_SALES_DEFAULT_KNOWLEDGE,
  PAMPA_SALES_DEFAULT_TONE,
} from './agent-system-prompt';
import { AgentsRepository } from './agents.repository';
import type {
  CreateAgentDto,
  LeadQueryDto,
  SimulatorMessageDto,
  UpdateAgentDto,
  UpdateLeadDto,
} from './dto/agent-admin.dto';

type AgentRow = NonNullable<Awaited<ReturnType<AgentsRepository['findAgent']>>>;

function toAgent(agent: AgentRow) {
  return {
    id: agent.id,
    name: agent.name,
    isActive: agent.is_active,
    tone: agent.tone,
    knowledge: agent.knowledge,
    ownerCompany: agent.owner_company,
    demoCompany: agent.demo_company,
    whatsappPhoneNumberId: agent.whatsapp_phone_number_id,
    createdAt: agent.created_at,
    updatedAt: agent.updated_at,
  };
}

@Injectable()
export class AgentsAdminService {
  constructor(
    private readonly repository: AgentsRepository,
    private readonly engine: AgentEngineService,
    private readonly audit: SecurityAuditService,
  ) {}

  async list() {
    const agents = await this.repository.listAgents();
    return agents.map((agent) => ({
      ...toAgent(agent),
      conversations: agent._count.conversations,
      leads: agent._count.leads,
    }));
  }

  async get(id: string) {
    return toAgent(await this.requireAgent(id));
  }

  async create(context: SecurityContext, dto: CreateAgentDto) {
    if (!(await this.repository.companyExists(dto.ownerCompanyId))) {
      throw new BadRequestException('La empresa dueña no existe.');
    }
    const agent = await this.repository.createAgent({
      ownerCompanyId: dto.ownerCompanyId,
      name: dto.name.trim(),
      tone: PAMPA_SALES_DEFAULT_TONE,
      knowledge: PAMPA_SALES_DEFAULT_KNOWLEDGE,
    });
    await this.audit.record({
      actorUserId: context.userId,
      sessionId: context.sessionId,
      eventType: 'AGENT_CREATED',
      result: 'SUCCESS',
      metadata: { agentId: agent.id, ownerCompanyId: dto.ownerCompanyId },
    });
    return this.get(agent.id);
  }

  async update(context: SecurityContext, id: string, dto: UpdateAgentDto) {
    await this.requireAgent(id);
    if (
      dto.demoCompanyId &&
      !(await this.repository.companyExists(dto.demoCompanyId))
    ) {
      throw new BadRequestException('La empresa demo no existe.');
    }
    try {
      await this.repository.updateAgent(id, {
        ...dto,
        name: dto.name?.trim(),
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new BadRequestException(
          'Ese número de WhatsApp ya está conectado a otro agente.',
        );
      }
      throw error;
    }
    await this.audit.record({
      actorUserId: context.userId,
      sessionId: context.sessionId,
      eventType: 'AGENT_UPDATED',
      result: 'SUCCESS',
      metadata: { agentId: id, fields: Object.keys(dto) },
    });
    return this.get(id);
  }

  async sendSimulatorMessage(id: string, dto: SimulatorMessageDto) {
    await this.requireAgent(id);
    const result = await this.engine.handleIncoming({
      agentId: id,
      channel: 'SIMULATOR',
      contactKey: dto.contactKey,
      contactName: dto.contactName?.trim() || undefined,
      text: dto.text,
    });
    return result;
  }

  async listConversations(id: string) {
    await this.requireAgent(id);
    const rows = await this.repository.listConversations(id);
    return rows.map((row) => ({
      id: row.id,
      channel: row.channel,
      contactKey: row.contact_key,
      contactName: row.contact_name,
      mode: row.mode,
      needsHuman: row.needs_human,
      lastMessageAt: row.last_message_at,
      messages: row._count.messages,
      leadStatus: row.leads[0]?.status ?? null,
    }));
  }

  async getConversationMessages(id: string, conversationId: string) {
    const conversation = await this.requireConversation(id, conversationId);
    const messages = await this.repository.recentMessages(conversation.id, 200);
    return messages.map((row) => ({
      role: row.role,
      content: row.content,
      createdAt: row.created_at,
    }));
  }

  async deleteConversation(id: string, conversationId: string) {
    const conversation = await this.requireConversation(id, conversationId);
    await this.repository.deleteConversation(conversation.id);
    return { deleted: true };
  }

  async listLeads(id: string, query: LeadQueryDto) {
    await this.requireAgent(id);
    const rows = await this.repository.listLeads(id, query.status);
    return rows.map((row) => ({
      id: row.id,
      conversationId: row.conversation_id,
      channel: row.conversation?.channel ?? null,
      contactKey: row.conversation?.contact_key ?? null,
      name: row.name,
      businessName: row.business_name,
      vertical: row.vertical,
      city: row.city,
      phone: row.phone,
      email: row.email,
      interest: row.interest,
      status: row.status,
      notes: row.notes,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  async updateLead(id: string, leadId: string, dto: UpdateLeadDto) {
    const lead = await this.repository.findLead(id, leadId);
    if (!lead) throw new NotFoundException('Lead no encontrado.');
    await this.repository.updateLead(lead.id, {
      status: dto.status,
      notes: dto.notes,
    });
    return { updated: true };
  }

  private async requireAgent(id: string) {
    const agent = await this.repository.findAgent(id);
    if (!agent) throw new NotFoundException('Agente no encontrado.');
    return agent;
  }

  private async requireConversation(id: string, conversationId: string) {
    const conversation = await this.repository.findConversation(
      id,
      conversationId,
    );
    if (!conversation) {
      throw new NotFoundException('Conversación no encontrada.');
    }
    return conversation;
  }
}
