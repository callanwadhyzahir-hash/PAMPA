import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { SecurityAuditService } from '../../auth/audit/security-audit.service';
import type { SecurityContext } from '../../auth/types/security-context';
import { AgentsRepository, type InboxScope } from '../agents.repository';
import { WhatsappCredentialsService } from '../whatsapp/whatsapp-credentials.service';
import { WhatsappClient, WhatsappSendError } from '../whatsapp/whatsapp.client';
import type { UpdateInboxConversationDto } from './dto/inbox.dto';

/** WhatsApp only lets a business write freely within 24 h of the contact's last message. */
const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * The human side of the WhatsApp agent: see the agents' WhatsApp
 * conversations, answer by hand (sent from the agent's number through the
 * Cloud API) and pause the bot while a person attends. Every query is scoped:
 * a client company sees only its own agents ({ companyId }); the platform
 * admin works on one agent at a time ({ agentId }), e.g. PAMPA's own bot.
 */
@Injectable()
export class AgentsInboxService {
  constructor(
    private readonly repository: AgentsRepository,
    private readonly credentials: WhatsappCredentialsService,
    private readonly whatsapp: WhatsappClient,
    private readonly audit: SecurityAuditService,
  ) {}

  async overview(context: SecurityContext) {
    const [agents, conversations, demoHost] = await Promise.all([
      this.repository.listCompanyAgents(context.companyId),
      this.listConversations({ companyId: context.companyId }),
      this.repository.findDemoHostAgent(context.companyId),
    ]);
    return {
      agents: agents.map((agent) => ({
        id: agent.id,
        name: agent.name,
        isActive: agent.is_active,
        whatsappConnected:
          Boolean(agent.whatsapp_phone_number_id) ||
          (Boolean(demoHost) && agent.kind === 'STORE' && agent.is_active),
      })),
      conversations,
    };
  }

  async listConversations(scope: InboxScope) {
    const rows = await this.repository.listInboxConversations(scope);
    const now = Date.now();
    return rows.map((row) => {
      const lead = row.leads[0];
      const last = row.messages[0];
      return {
        id: row.id,
        agent: row.agent,
        channel: row.channel,
        contactKey: row.contact_key,
        contactName: row.contact_name ?? lead?.name ?? null,
        needsHuman: row.needs_human,
        botPaused: row.bot_paused,
        lastMessageAt: row.last_message_at,
        lastMessage: last
          ? { role: last.role, preview: last.content.slice(0, 140) }
          : null,
        canReply: this.canReply(row.channel, row.last_user_message_at, now),
        lead: lead
          ? { name: lead.name, interest: lead.interest, status: lead.status }
          : null,
      };
    });
  }

  async messages(scope: InboxScope, conversationId: string) {
    const conversation = await this.requireConversation(scope, conversationId);
    const rows = await this.repository.recentMessages(conversation.id, 200);
    return {
      id: conversation.id,
      channel: conversation.channel,
      contactKey: conversation.contact_key,
      contactName: conversation.contact_name,
      needsHuman: conversation.needs_human,
      botPaused: conversation.bot_paused,
      canReply: this.canReply(
        conversation.channel,
        conversation.last_user_message_at,
        Date.now(),
      ),
      messages: rows.map((row) => ({
        id: row.id,
        role: row.role,
        content: row.content,
        createdAt: row.created_at,
      })),
    };
  }

  /**
   * Manual reply from the inbox. Taking the conversation pauses the bot (so
   * it doesn't answer over the person) and clears the "needs human" flag.
   */
  async reply(
    context: SecurityContext,
    scope: InboxScope,
    conversationId: string,
    text: string,
  ) {
    const conversation = await this.requireConversation(scope, conversationId);
    const body = text.trim();
    if (!body) throw new BadRequestException('Escribí un mensaje.');
    if (conversation.channel === 'WEB') {
      // Store web chat: the visitor's widget picks the reply up by polling.
      await this.takeOver(context, conversation, body);
      return this.messages(scope, conversation.id);
    }
    if (!this.inWindow(conversation.last_user_message_at, Date.now())) {
      throw new BadRequestException(
        'Pasaron más de 24 horas desde el último mensaje del cliente: WhatsApp no permite responder hasta que vuelva a escribir.',
      );
    }
    // A demo store agent answers through the number it borrows from its host.
    const agent = conversation.agent.whatsapp_phone_number_id
      ? conversation.agent
      : ((await this.repository.findDemoHostAgent(
          conversation.agent.owner_company_id,
        )) ?? conversation.agent);
    if (!agent.whatsapp_phone_number_id) {
      throw new ServiceUnavailableException(
        'El asistente no tiene un número de WhatsApp conectado.',
      );
    }
    const accessToken = this.credentials.accessTokenFor(agent);
    if (!accessToken) {
      throw new ServiceUnavailableException(
        'Falta el token de WhatsApp del asistente. Avisale al equipo de PAMPA.',
      );
    }
    try {
      await this.whatsapp.sendText(
        accessToken,
        agent.whatsapp_phone_number_id,
        conversation.contact_key,
        body,
      );
    } catch (error) {
      if (error instanceof WhatsappSendError) {
        throw new BadRequestException(
          `WhatsApp no aceptó el mensaje (código ${error.code ?? error.status}).`,
        );
      }
      throw error;
    }
    await this.takeOver(context, conversation, body);
    return this.messages(scope, conversation.id);
  }

  async update(
    scope: InboxScope,
    conversationId: string,
    dto: UpdateInboxConversationDto,
  ) {
    const conversation = await this.requireConversation(scope, conversationId);
    if (dto.botPaused !== undefined) {
      await this.repository.setBotPaused(conversation.id, dto.botPaused);
    }
    if (dto.needsHuman !== undefined) {
      await this.repository.setNeedsHuman(conversation.id, dto.needsHuman);
    }
    return this.messages(scope, conversation.id);
  }

  /**
   * Stores a manual reply. Taking the conversation pauses the bot (so it
   * doesn't answer over the person) and clears the "needs human" flag.
   */
  private async takeOver(
    context: SecurityContext,
    conversation: { id: string; agent_id: string },
    body: string,
  ) {
    await this.repository.addMessage(conversation.id, 'human', body);
    await this.repository.setBotPaused(conversation.id, true);
    await this.repository.setNeedsHuman(conversation.id, false);
    await this.audit.record({
      companyId: context.companyId,
      actorUserId: context.userId,
      sessionId: context.sessionId,
      eventType: 'AGENT_INBOX_REPLIED',
      result: 'SUCCESS',
      metadata: {
        conversationId: conversation.id,
        agentId: conversation.agent_id,
      },
    });
  }

  /** Web chat has no service window; WhatsApp allows free text for 24 h. */
  private canReply(
    channel: string,
    lastUserMessageAt: Date | null,
    now: number,
  ) {
    return channel === 'WEB' || this.inWindow(lastUserMessageAt, now);
  }

  private inWindow(lastUserMessageAt: Date | null, now: number) {
    return (
      lastUserMessageAt !== null &&
      now - lastUserMessageAt.getTime() < SERVICE_WINDOW_MS
    );
  }

  private async requireConversation(scope: InboxScope, conversationId: string) {
    const conversation = await this.repository.findInboxConversation(
      scope,
      conversationId,
    );
    if (!conversation)
      throw new NotFoundException('Conversación no encontrada.');
    return conversation;
  }
}
