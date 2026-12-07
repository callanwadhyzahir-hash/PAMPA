import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';

export type AgentChannel = 'SIMULATOR' | 'WHATSAPP';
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
    tone: string;
    knowledge: string;
  }) {
    return this.prisma.agent.create({
      data: {
        owner_company_id: data.ownerCompanyId,
        name: data.name,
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
      select: { role: true, content: true, created_at: true },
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
    role: 'user' | 'assistant',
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
    await this.prisma.agent_conversation.update({
      where: { id: conversationId },
      data: { last_message_at: new Date() },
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
