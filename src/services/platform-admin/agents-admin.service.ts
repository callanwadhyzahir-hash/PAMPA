import type { InboxConversation, InboxConversationSummary } from "@/services/agents/agents-inbox.service";
import { apiFetch } from "@/services/api";

interface ApiEnvelope<T> {
  data: T;
}

export type LeadStatus = "NEW" | "CONTACTED" | "WON" | "LOST";
export type AgentKind = "SALES" | "STORE";

export interface AgentCompanyRef {
  id: string;
  name: string;
}

export interface AgentConfig {
  id: string;
  name: string;
  isActive: boolean;
  kind: AgentKind;
  tone: string;
  knowledge: string;
  ownerCompany: AgentCompanyRef;
  demoCompany: AgentCompanyRef | null;
  whatsappPhoneNumberId: string | null;
  whatsappWabaId: string | null;
  hasOwnAccessToken: boolean;
  hasOwnAppSecret: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AgentSummary extends AgentConfig {
  conversations: number;
  leads: number;
}

export interface AgentReply {
  conversationId: string;
  reply: string;
  needsHuman: boolean;
  creditsUsed: number;
}

export interface AgentConversation {
  id: string;
  channel: "SIMULATOR" | "WHATSAPP";
  contactKey: string;
  contactName: string | null;
  mode: string;
  needsHuman: boolean;
  lastMessageAt: string;
  messages: number;
  leadStatus: LeadStatus | null;
}

export interface WhatsappCheckResult {
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  nameStatus: string | null;
  qualityRating: string | null;
  codeVerificationStatus: string | null;
  subscribed: boolean;
  usingOwnCredentials: boolean;
}

export interface AgentMessage {
  role: "user" | "assistant" | "human";
  content: string;
  createdAt: string;
}

export interface AgentLead {
  id: string;
  conversationId: string | null;
  channel: string | null;
  contactKey: string | null;
  name: string | null;
  businessName: string | null;
  vertical: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  interest: string | null;
  status: LeadStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

const base = "/platform-admin/agents";
const json = { "Content-Type": "application/json" };

export const agentsAdminService = {
  async list() {
    return (await apiFetch<ApiEnvelope<AgentSummary[]>>(base)).data;
  },

  async create(input: { ownerCompanyId: string; name: string; kind: AgentKind }) {
    return (
      await apiFetch<ApiEnvelope<AgentConfig>>(base, {
        method: "POST",
        headers: json,
        body: JSON.stringify(input),
      })
    ).data;
  },

  async update(
    id: string,
    input: Partial<{
      name: string;
      isActive: boolean;
      tone: string;
      knowledge: string;
      demoCompanyId: string | null;
      whatsappPhoneNumberId: string | null;
      kind: AgentKind;
      whatsappWabaId: string | null;
      whatsappAccessToken: string | null;
      whatsappAppSecret: string | null;
    }>,
  ) {
    return (
      await apiFetch<ApiEnvelope<AgentConfig>>(`${base}/${id}`, {
        method: "PATCH",
        headers: json,
        body: JSON.stringify(input),
      })
    ).data;
  },

  async checkWhatsapp(id: string) {
    return (
      await apiFetch<ApiEnvelope<WhatsappCheckResult>>(`${base}/${id}/whatsapp/check`, {
        method: "POST",
      })
    ).data;
  },

  async sendSimulatorMessage(id: string, input: { contactKey: string; contactName?: string; text: string }) {
    return (
      await apiFetch<ApiEnvelope<AgentReply>>(`${base}/${id}/simulator/messages`, {
        method: "POST",
        headers: json,
        body: JSON.stringify(input),
      })
    ).data;
  },

  /** WhatsApp inbox of one agent, same shapes as the client inbox. */
  inbox(id: string) {
    const root = `${base}/${id}/inbox`;
    const json = { "Content-Type": "application/json" };
    return {
      async list() {
        return (await apiFetch<ApiEnvelope<InboxConversationSummary[]>>(root)).data;
      },
      async conversation(conversationId: string) {
        return (await apiFetch<ApiEnvelope<InboxConversation>>(`${root}/${conversationId}`)).data;
      },
      async remove(conversationId: string) {
        await apiFetch(`${base}/${id}/conversations/${conversationId}`, { method: "DELETE" });
      },
      async reply(conversationId: string, text: string) {
        return (
          await apiFetch<ApiEnvelope<InboxConversation>>(`${root}/${conversationId}/reply`, {
            method: "POST",
            headers: json,
            body: JSON.stringify({ text }),
          })
        ).data;
      },
      async update(conversationId: string, input: { botPaused?: boolean; needsHuman?: boolean }) {
        return (
          await apiFetch<ApiEnvelope<InboxConversation>>(`${root}/${conversationId}`, {
            method: "PATCH",
            headers: json,
            body: JSON.stringify(input),
          })
        ).data;
      },
    };
  },

  async conversations(id: string) {
    return (await apiFetch<ApiEnvelope<AgentConversation[]>>(`${base}/${id}/conversations`)).data;
  },

  async messages(id: string, conversationId: string) {
    return (
      await apiFetch<ApiEnvelope<AgentMessage[]>>(`${base}/${id}/conversations/${conversationId}/messages`)
    ).data;
  },

  async deleteConversation(id: string, conversationId: string) {
    await apiFetch(`${base}/${id}/conversations/${conversationId}`, { method: "DELETE" });
  },

  async leads(id: string, status?: LeadStatus) {
    const query = status ? `?status=${status}` : "";
    return (await apiFetch<ApiEnvelope<AgentLead[]>>(`${base}/${id}/leads${query}`)).data;
  },

  async updateLead(id: string, leadId: string, input: { status?: LeadStatus; notes?: string | null }) {
    await apiFetch(`${base}/${id}/leads/${leadId}`, {
      method: "PATCH",
      headers: json,
      body: JSON.stringify(input),
    });
  },
};
