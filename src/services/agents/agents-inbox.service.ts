import { apiFetch } from "@/services/api";

interface ApiEnvelope<T> {
  data: T;
}

export interface InboxAgent {
  id: string;
  name: string;
  isActive: boolean;
  whatsappConnected: boolean;
  /** Answers the online store's chat bubble. */
  webChat?: boolean;
}

export type InboxChannel = "WHATSAPP" | "WEB";

export interface InboxConversationSummary {
  id: string;
  agent: { id: string; name: string };
  channel?: InboxChannel;
  contactKey: string;
  contactName: string | null;
  needsHuman: boolean;
  botPaused: boolean;
  lastMessageAt: string;
  lastMessage: { role: InboxMessageRole; preview: string } | null;
  canReply: boolean;
  lead: { name: string | null; interest: string | null; status: string } | null;
}

export type InboxMessageRole = "user" | "assistant" | "human";

export interface InboxConversation {
  id: string;
  channel?: InboxChannel;
  contactKey: string;
  contactName: string | null;
  needsHuman: boolean;
  botPaused: boolean;
  canReply: boolean;
  messages: { id: string; role: InboxMessageRole; content: string; createdAt: string }[];
}

const base = "/agents/inbox";
const json = { "Content-Type": "application/json" };

export const agentsInboxService = {
  async overview() {
    return (
      await apiFetch<ApiEnvelope<{ agents: InboxAgent[]; conversations: InboxConversationSummary[] }>>(base)
    ).data;
  },

  async conversation(id: string) {
    return (await apiFetch<ApiEnvelope<InboxConversation>>(`${base}/conversations/${id}`)).data;
  },

  async reply(id: string, text: string) {
    return (
      await apiFetch<ApiEnvelope<InboxConversation>>(`${base}/conversations/${id}/reply`, {
        method: "POST",
        headers: json,
        body: JSON.stringify({ text }),
      })
    ).data;
  },

  async update(id: string, input: { botPaused?: boolean; needsHuman?: boolean }) {
    return (
      await apiFetch<ApiEnvelope<InboxConversation>>(`${base}/conversations/${id}`, {
        method: "PATCH",
        headers: json,
        body: JSON.stringify(input),
      })
    ).data;
  },
};
