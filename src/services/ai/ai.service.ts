import { apiFetch } from "@/services/api";

interface ApiEnvelope<T> {
  data: T;
}

export interface AiUsageStatus {
  enabled: boolean;
  plan: string | null;
  creditsUsed: number;
  creditsLimit: number;
  percentageUsed: number;
  periodStart: string | null;
  periodEnd: string | null;
  remaining: number;
}

export interface AiConversationTurn {
  role: "user" | "assistant";
  content: string;
}

/** Prepared by PAMPA IA but NOT applied — the user confirms it in the chat, which then calls the regular stock endpoint. */
export interface StockAdjustmentProposal {
  id: string;
  kind: "stock_adjustment";
  productId: string;
  productName: string;
  sku: string;
  variantId: string | null;
  variantLabel: string | null;
  warehouseId: string;
  warehouseName: string;
  unit: string;
  currentQuantity: number;
  movementType: "ADJUSTMENT_IN" | "ADJUSTMENT_OUT";
  quantity: number;
  resultingQuantity: number;
  reason: string;
}

export type AiActionProposal = StockAdjustmentProposal;

export interface AiChatResult {
  reply: string;
  actions?: AiActionProposal[];
  usage: {
    creditsUsed: number;
    creditsRemaining: number;
    percentageUsed: number;
  };
}

export const aiService = {
  async usage() {
    return (await apiFetch<ApiEnvelope<AiUsageStatus>>("/ai/usage")).data;
  },

  async chat(message: string, conversationContext?: AiConversationTurn[]) {
    return (
      await apiFetch<ApiEnvelope<AiChatResult>>("/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, conversationContext }),
      })
    ).data;
  },
};
