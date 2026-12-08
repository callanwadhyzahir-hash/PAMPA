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
  STORE_DEFAULT_KNOWLEDGE,
  STORE_DEFAULT_TONE,
} from './agent-system-prompt';
import { AgentsRepository } from './agents.repository';
import { WhatsappCredentialsService } from './whatsapp/whatsapp-credentials.service';
import { WhatsappClient, WhatsappSendError } from './whatsapp/whatsapp.client';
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
    kind: agent.kind,
    ownerCompany: agent.owner_company,
    demoCompany: agent.demo_company,
    whatsappPhoneNumberId: agent.whatsapp_phone_number_id,
    whatsappWabaId: agent.whatsapp_waba_id,
    // Secrets never leave the server: only whether the client's own are set.
    hasOwnAccessToken: Boolean(agent.whatsapp_access_token_enc),
    hasOwnAppSecret: Boolean(agent.whatsapp_app_secret_enc),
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
    private readonly credentials: WhatsappCredentialsService,
    private readonly whatsapp: WhatsappClient,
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
    const kind = dto.kind ?? 'SALES';
    const agent = await this.repository.createAgent({
      ownerCompanyId: dto.ownerCompanyId,
      name: dto.name.trim(),
      kind,
      tone: kind === 'STORE' ? STORE_DEFAULT_TONE : PAMPA_SALES_DEFAULT_TONE,
      knowledge:
        kind === 'STORE'
          ? STORE_DEFAULT_KNOWLEDGE
          : PAMPA_SALES_DEFAULT_KNOWLEDGE,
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
    const { whatsappAccessToken, whatsappAppSecret, ...rest } = dto;
    try {
      await this.repository.updateAgent(id, {
        ...rest,
        name: dto.name?.trim(),
        whatsappAccessTokenEnc: this.encryptOrClear(whatsappAccessToken),
        whatsappAppSecretEnc: this.encryptOrClear(whatsappAppSecret),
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

  /**
   * Checks the agent's WhatsApp wiring against Meta: reads the number with
   * the agent's token (proves token + phone id) and, with a WABA id,
   * subscribes the token's app so its webhook receives the messages.
   */
  async checkWhatsapp(context: SecurityContext, id: string) {
    const agent = await this.requireAgent(id);
    if (!agent.whatsapp_phone_number_id) {
      throw new BadRequestException('Cargá primero el Phone Number ID.');
    }
    const accessToken = this.credentials.accessTokenFor(agent);
    if (!accessToken) {
      throw new BadRequestException(
        'El agente no tiene token propio y no hay token global configurado.',
      );
    }
    try {
      const phone = await this.whatsapp.getPhoneNumber(
        accessToken,
        agent.whatsapp_phone_number_id,
      );
      let subscribed = false;
      if (agent.whatsapp_waba_id) {
        await this.whatsapp.subscribeApp(accessToken, agent.whatsapp_waba_id);
        subscribed = true;
      }
      await this.audit.record({
        actorUserId: context.userId,
        sessionId: context.sessionId,
        eventType: 'AGENT_WHATSAPP_CHECKED',
        result: 'SUCCESS',
        metadata: { agentId: id, subscribed },
      });
      return {
        ...phone,
        subscribed,
        usingOwnCredentials: Boolean(agent.whatsapp_access_token_enc),
      };
    } catch (error) {
      if (error instanceof WhatsappSendError) {
        throw new BadRequestException(
          `Meta rechazó la consulta (código ${error.code ?? error.status}): ${
            error.metaMessage ?? 'sin detalle'
          }`,
        );
      }
      throw error;
    }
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

  /** undefined = leave as is, null/'' = clear, text = encrypt. */
  private encryptOrClear(value: string | null | undefined) {
    if (value === undefined) return undefined;
    if (value === null || !value.trim()) return null;
    return this.credentials.encrypt(value.trim());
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
