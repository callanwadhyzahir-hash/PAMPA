import { Injectable, NotFoundException } from '@nestjs/common';

import { AiGatewayService } from '../ai/gateway/ai-gateway.service';
import { buildAgentSystemPrompt } from './agent-system-prompt';
import { AgentCatalogService } from './agent-catalog.service';
import { AgentOrderService } from './agent-order.service';
import {
  buildAgentTools,
  buildCatalogTool,
  buildOrderTool,
  buildTradeInTool,
  type AgentTool,
  type AgentToolContext,
} from './agent-tools';
import { AgentsRepository, type AgentChannel } from './agents.repository';

/** Prior messages loaded from the DB for each turn (user + assistant). */
const HISTORY_MESSAGES = 20;
const MAX_INCOMING_CHARS = 2000;

export interface IncomingMessage {
  agentId: string;
  channel: AgentChannel;
  contactKey: string;
  contactName?: string;
  text: string;
  /** Channel message id (WhatsApp wamid) — a re-delivered id is ignored. */
  externalId?: string;
  /** Extra system context for this turn (e.g. the shared-number demo). */
  note?: string;
}

/**
 * `duplicate: true` means the channel re-delivered a message already handled;
 * `paused: true` means a person took the conversation over. In both cases
 * nothing must be sent.
 */
export interface AgentReply {
  duplicate?: boolean;
  paused?: boolean;
  conversationId: string;
  reply: string;
  needsHuman: boolean;
  /** This message made the conversation need a person (it didn't before): alert the team. */
  escalated?: boolean;
  creditsUsed: number;
}

/**
 * Channel-agnostic core of every conversational agent: the simulator today,
 * the WhatsApp webhook later — both call handleIncoming() and only differ in
 * how they deliver the reply. See docs/pampa-agents.md.
 */
@Injectable()
export class AgentEngineService {
  private readonly salesTools: AgentTool[];
  private readonly storeTools: AgentTool[];

  constructor(
    private readonly repository: AgentsRepository,
    private readonly gateway: AiGatewayService,
    catalog: AgentCatalogService,
    orders: AgentOrderService,
  ) {
    this.salesTools = buildAgentTools(repository);
    this.storeTools = [
      ...this.salesTools,
      buildCatalogTool(catalog),
      buildTradeInTool(catalog),
      buildOrderTool(orders),
    ];
  }

  async handleIncoming(message: IncomingMessage): Promise<AgentReply> {
    const agent = await this.repository.findAgent(message.agentId);
    if (!agent || !agent.is_active) {
      throw new NotFoundException('Agente no encontrado o inactivo.');
    }
    const text = message.text.trim().slice(0, MAX_INCOMING_CHARS);
    const conversation = await this.repository.upsertConversation(
      agent.id,
      message.channel,
      message.contactKey,
      message.contactName,
    );
    const history = await this.repository.recentMessages(
      conversation.id,
      HISTORY_MESSAGES,
    );

    // Claim the incoming message first (dedupe on externalId), then think.
    const claimed = await this.repository.addMessage(
      conversation.id,
      'user',
      text,
      message.externalId,
    );
    if (!claimed) {
      return {
        duplicate: true,
        conversationId: conversation.id,
        reply: '',
        needsHuman: conversation.needs_human,
        creditsUsed: 0,
      };
    }
    if (conversation.bot_paused) {
      // A person is attending: surface the new message in their inbox.
      await this.repository.setNeedsHuman(conversation.id, true);
      return {
        paused: true,
        conversationId: conversation.id,
        reply: '',
        needsHuman: true,
        escalated: !conversation.needs_human,
        creditsUsed: 0,
      };
    }

    const tools = agent.kind === 'STORE' ? this.storeTools : this.salesTools;
    const toolContext: AgentToolContext = {
      agentId: agent.id,
      conversationId: conversation.id,
      ownerCompanyId: agent.owner_company_id,
    };
    const result = await this.gateway.agentChat({
      ownerCompanyId: agent.owner_company_id,
      agentId: agent.id,
      contactKey: message.contactKey,
      systemPrompt: message.note
        ? `${buildAgentSystemPrompt(agent, message.channel)}\n\n${message.note}`
        : buildAgentSystemPrompt(agent, message.channel),
      history: history.map((row) => ({
        // A manual reply from the inbox reads to the model as its own turn.
        role: row.role === 'user' ? 'user' : 'assistant',
        content: row.content,
      })),
      message: text,
      tools: tools.map((tool) => tool.definition),
      executeTool: (name, args) => {
        const tool = tools.find((item) => item.definition.name === name);
        if (!tool) return Promise.resolve({ error: 'TOOL_NOT_FOUND' });
        return tool.handler(args, toolContext);
      },
    });

    await this.repository.addMessage(
      conversation.id,
      'assistant',
      result.reply,
    );
    const updated = await this.repository.findConversation(
      agent.id,
      conversation.id,
    );
    const needsHuman = updated?.needs_human ?? false;
    return {
      conversationId: conversation.id,
      reply: result.reply,
      needsHuman,
      escalated: needsHuman && !conversation.needs_human,
      creditsUsed: result.creditsUsed,
    };
  }
}
