import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import { TRACKING_FAILED_NOTE } from '../apple/shared/tracking-notice';

export type AgentChannel = 'SIMULATOR' | 'WHATSAPP' | 'WEB';

/** Channels a person can see and answer from the inbox. */
export const INBOX_CHANNELS: AgentChannel[] = ['WHATSAPP', 'WEB'];
export type AgentKind = 'SALES' | 'STORE';
export type AgentMessageRole = 'user' | 'assistant' | 'human';
export type LeadStatus = 'NEW' | 'CONTACTED' | 'WON' | 'LOST';

export interface LeadFields {
  name?: string;
  businessName?: string;
  vertical?: string;
  city?: string;
  phone?: string;
  email?: string;
  interest?: string;
}

const LEAD_COLUMNS: Record<keyof LeadFields, string> = {
  name: 'name',
  businessName: 'business_name',
  vertical: 'vertical',
  city: 'city',
  phone: 'phone',
  email: 'email',
  interest: 'interest',
};

export interface AgentConfigInput {
  name?: string;
  isActive?: boolean;
  tone?: string;
  knowledge?: string;
  demoCompanyId?: string | null;
  whatsappPhoneNumberId?: string | null;
  whatsappWabaId?: string | null;
  /** Already encrypted; null clears it (falls back to the global token). */
  whatsappAccessTokenEnc?: string | null;
  whatsappAppSecretEnc?: string | null;
}

/** Who an inbox query covers: every agent of a company, or one agent. */
export type InboxScope = { companyId: string } | { agentId: string };

function inboxScopeWhere(scope: InboxScope) {
  return 'agentId' in scope
    ? { agent_id: scope.agentId }
    : { agent: { owner_company_id: scope.companyId } };
}

@Injectable()
export class AgentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  listAgents() {
    return this.prisma.agent.findMany({
      orderBy: { created_at: 'asc' },
      include: {
        owner_company: { select: { id: true, name: true } },
        demo_company: { select: { id: true, name: true } },
        _count: { select: { conversations: true, leads: true } },
      },
    });
  }

  findAgent(id: string) {
    return this.prisma.agent.findUnique({
      where: { id },
      include: {
        owner_company: { select: { id: true, name: true } },
        demo_company: { select: { id: true, name: true } },
      },
    });
  }

  companyExists(id: string) {
    return this.prisma.company
      .count({ where: { id } })
      .then((count) => count > 0);
  }

  createAgent(data: {
    ownerCompanyId: string;
    name: string;
    kind: AgentKind;
    tone: string;
    knowledge: string;
  }) {
    return this.prisma.agent.create({
      data: {
        owner_company_id: data.ownerCompanyId,
        name: data.name,
        kind: data.kind,
        tone: data.tone,
        knowledge: data.knowledge,
      },
    });
  }

  updateAgent(id: string, data: AgentConfigInput) {
    return this.prisma.agent.update({
      where: { id },
      data: {
        name: data.name,
        is_active: data.isActive,
        tone: data.tone,
        knowledge: data.knowledge,
        demo_company_id: data.demoCompanyId,
        whatsapp_phone_number_id: data.whatsappPhoneNumberId,
        whatsapp_waba_id: data.whatsappWabaId,
        whatsapp_access_token_enc: data.whatsappAccessTokenEnc,
        whatsapp_app_secret_enc: data.whatsappAppSecretEnc,
        updated_at: new Date(),
      },
    });
  }

  upsertConversation(
    agentId: string,
    channel: AgentChannel,
    contactKey: string,
    contactName?: string,
  ) {
    return this.prisma.agent_conversation.upsert({
      where: {
        agent_id_channel_contact_key: {
          agent_id: agentId,
          channel,
          contact_key: contactKey,
        },
      },
      create: {
        agent_id: agentId,
        channel,
        contact_key: contactKey,
        contact_name: contactName,
      },
      update: contactName ? { contact_name: contactName } : {},
    });
  }

  findConversation(agentId: string, conversationId: string) {
    return this.prisma.agent_conversation.findFirst({
      where: { id: conversationId, agent_id: agentId },
    });
  }

  listConversations(agentId: string, channel?: AgentChannel) {
    return this.prisma.agent_conversation.findMany({
      where: { agent_id: agentId, channel },
      orderBy: { last_message_at: 'desc' },
      take: 100,
      include: {
        _count: { select: { messages: true } },
        leads: { select: { id: true, status: true } },
      },
    });
  }

  /** Oldest first, only the last `limit` messages. */
  async recentMessages(conversationId: string, limit: number) {
    const rows = await this.prisma.agent_message.findMany({
      where: { conversation_id: conversationId },
      orderBy: { created_at: 'desc' },
      take: limit,
      select: { id: true, role: true, content: true, created_at: true },
    });
    return rows.reverse();
  }

  /**
   * Stores one message. With `externalId` (WhatsApp wamid) the unique index
   * makes this the dedupe point: returns false when the channel re-delivered
   * a message we already have, so the caller must not answer it again.
   */
  async addMessage(
    conversationId: string,
    role: AgentMessageRole,
    content: string,
    externalId?: string,
  ): Promise<boolean> {
    try {
      await this.prisma.agent_message.create({
        data: {
          conversation_id: conversationId,
          role,
          content,
          external_id: externalId,
        },
      });
    } catch (error) {
      if (
        externalId &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return false;
      }
      throw error;
    }
    const now = new Date();
    await this.prisma.agent_conversation.update({
      where: { id: conversationId },
      data:
        role === 'user'
          ? { last_message_at: now, last_user_message_at: now }
          : { last_message_at: now },
    });
    return true;
  }

  messageExists(externalId: string) {
    return this.prisma.agent_message
      .count({ where: { external_id: externalId } })
      .then((count) => count > 0);
  }

  findAgentByWhatsappPhone(phoneNumberId: string) {
    return this.prisma.agent.findUnique({
      where: { whatsapp_phone_number_id: phoneNumberId },
    });
  }

  /**
   * Number that writes to a shop's customers: the shop's own when it connected
   * one with its credentials, otherwise PAMPA's (global credentials).
   */
  async findNoticeSender(companyId: string) {
    const connected = {
      is_active: true,
      whatsapp_phone_number_id: { not: null },
    };
    return (
      (await this.prisma.agent.findFirst({
        where: {
          ...connected,
          owner_company_id: companyId,
          whatsapp_access_token_enc: { not: null },
        },
        orderBy: { created_at: 'asc' },
      })) ??
      this.prisma.agent.findFirst({
        where: {
          ...connected,
          kind: 'SALES',
          whatsapp_access_token_enc: null,
        },
        orderBy: { created_at: 'asc' },
      })
    );
  }

  /** Meta could not deliver the tracking link: leave it on the order. */
  async recordRepairNoticeFailure(orderId: string) {
    const order = await this.prisma.repair_order.findUnique({
      where: { id: orderId },
      select: { id: true, company_id: true },
    });
    if (!order) return;
    const recorded = await this.prisma.repair_order_event.findFirst({
      where: { repair_order_id: order.id, note: TRACKING_FAILED_NOTE },
      select: { id: true },
    });
    if (recorded) return;
    await this.prisma.repair_order_event.create({
      data: {
        company_id: order.company_id,
        repair_order_id: order.id,
        note: TRACKING_FAILED_NOTE,
        visible_to_customer: false,
      },
    });
  }

  findAgentSecretsByWhatsappPhones(phoneNumberIds: string[]) {
    return this.prisma.agent.findMany({
      where: { whatsapp_phone_number_id: { in: phoneNumberIds } },
      select: { whatsapp_app_secret_enc: true },
    });
  }

  /** The owner's public store slug, only while the store is enabled. */
  async findEnabledCatalogSlug(companyId: string): Promise<string | null> {
    const catalog = await this.prisma.catalog.findFirst({
      where: { company_id: companyId, is_enabled: true },
      select: { slug: true },
    });
    return catalog?.slug ?? null;
  }

  setBotPaused(conversationId: string, paused: boolean) {
    return this.prisma.agent_conversation.update({
      where: { id: conversationId },
      data: { bot_paused: paused },
    });
  }

  setNeedsHuman(conversationId: string, needsHuman: boolean) {
    return this.prisma.agent_conversation.update({
      where: { id: conversationId },
      data: { needs_human: needsHuman },
    });
  }

  /** Inbox (WhatsApp + store web chat) of a company (all its agents) or of a single agent (platform admin). */
  listInboxConversations(scope: InboxScope) {
    return this.prisma.agent_conversation.findMany({
      where: { channel: { in: INBOX_CHANNELS }, ...inboxScopeWhere(scope) },
      orderBy: [{ needs_human: 'desc' }, { last_message_at: 'desc' }],
      take: 200,
      include: {
        agent: { select: { id: true, name: true } },
        leads: { select: { name: true, interest: true, status: true } },
        messages: {
          orderBy: { created_at: 'desc' },
          take: 1,
          select: { role: true, content: true },
        },
      },
    });
  }

  findInboxConversation(scope: InboxScope, conversationId: string) {
    return this.prisma.agent_conversation.findFirst({
      where: {
        id: conversationId,
        channel: { in: INBOX_CHANNELS },
        ...inboxScopeWhere(scope),
      },
      include: { agent: true },
    });
  }

  listCompanyAgents(companyId: string) {
    return this.prisma.agent.findMany({
      where: { owner_company_id: companyId },
      select: {
        id: true,
        name: true,
        kind: true,
        is_active: true,
        whatsapp_phone_number_id: true,
      },
    });
  }

  /**
   * Demo routing: the active STORE agent of the host agent's demo company,
   * with the names a message may use to ask for it (company, store, slug).
   */
  async findDemoAgent(host: { id: string; demo_company_id: string | null }) {
    if (!host.demo_company_id) return null;
    const agent = await this.prisma.agent.findFirst({
      where: {
        owner_company_id: host.demo_company_id,
        kind: 'STORE',
        is_active: true,
        id: { not: host.id },
      },
      orderBy: { created_at: 'asc' },
      select: {
        id: true,
        name: true,
        owner_company: {
          select: {
            name: true,
            catalog: { select: { slug: true, display_name: true } },
          },
        },
      },
    });
    if (!agent) return null;
    const { catalog } = agent.owner_company;
    const names = [agent.owner_company.name];
    if (catalog)
      names.push(catalog.display_name, catalog.slug.replace(/-/g, ' '));
    return { id: agent.id, name: agent.name, names };
  }

  /** The WhatsApp agent that lends its number to a demo company's store agent. */
  findDemoHostAgent(demoCompanyId: string) {
    return this.prisma.agent.findFirst({
      where: {
        demo_company_id: demoCompanyId,
        is_active: true,
        whatsapp_phone_number_id: { not: null },
      },
      orderBy: { created_at: 'asc' },
    });
  }

  /**
   * Retention: drops messages older than the cutoff and conversations idle
   * since then (messages cascade; leads survive with conversation_id = null).
   */
  async purgeOlderThan(cutoff: Date) {
    const messages = await this.prisma.agent_message.deleteMany({
      where: { created_at: { lt: cutoff } },
    });
    const conversations = await this.prisma.agent_conversation.deleteMany({
      where: { last_message_at: { lt: cutoff } },
    });
    return { messages: messages.count, conversations: conversations.count };
  }

  deleteConversation(conversationId: string) {
    return this.prisma.agent_conversation.delete({
      where: { id: conversationId },
    });
  }

  /** The WhatsApp conversation an agent has with one contact (24 h window checks). */
  findContactConversation(agentId: string, contactKey: string) {
    return this.prisma.agent_conversation.findFirst({
      where: {
        agent_id: agentId,
        channel: 'WHATSAPP',
        contact_key: contactKey,
      },
      select: { last_user_message_at: true, last_message_at: true },
    });
  }

  markNeedsHuman(conversationId: string) {
    return this.prisma.agent_conversation.update({
      where: { id: conversationId },
      data: { needs_human: true },
    });
  }

  async upsertLead(
    agentId: string,
    conversationId: string,
    fields: LeadFields,
  ) {
    const data: Record<string, string> = {};
    for (const key of Object.keys(LEAD_COLUMNS) as (keyof LeadFields)[]) {
      const value = fields[key];
      if (value) data[LEAD_COLUMNS[key]] = value;
    }
    return this.prisma.agent_lead.upsert({
      where: { conversation_id: conversationId },
      create: { agent_id: agentId, conversation_id: conversationId, ...data },
      update: { ...data, updated_at: new Date() },
    });
  }

  listLeads(agentId: string, status?: LeadStatus) {
    return this.prisma.agent_lead.findMany({
      where: { agent_id: agentId, status },
      orderBy: { created_at: 'desc' },
      take: 200,
      include: {
        conversation: { select: { channel: true, contact_key: true } },
      },
    });
  }

  findLead(agentId: string, leadId: string) {
    return this.prisma.agent_lead.findFirst({
      where: { id: leadId, agent_id: agentId },
    });
  }

  updateLead(
    leadId: string,
    data: { status?: LeadStatus; notes?: string | null },
  ) {
    return this.prisma.agent_lead.update({
      where: { id: leadId },
      data: { ...data, updated_at: new Date() },
    });
  }
}
