import { Injectable, Logger, NotFoundException } from '@nestjs/common';

import { RateLimitService } from '../../auth/rate-limit/rate-limit.service';
import { AgentEngineService } from '../agent-engine.service';
import { AgentsRepository } from '../agents.repository';

const MESSAGE_LIMIT = 30;
const MESSAGE_WINDOW_MS = 10 * 60 * 1000;
const HISTORY_LIMIT = 60;

const FALLBACK_REPLY =
  'Ahora no puedo responderte. Dejame tu nombre y tu WhatsApp y un vendedor te escribe en breve.';

/** contact_key of a web visitor: the browser's random session id. */
function contactKey(session: string) {
  return `web:${session}`;
}

/**
 * Store web chat: the bubble on the public store talks to the owner's STORE
 * agent through the same engine as WhatsApp (channel 'WEB'). Conversations
 * land in the company inbox; a manual reply from there is picked up by the
 * widget polling messages(). Only what this visitor wrote and was answered is
 * ever returned, keyed by its unguessable session id.
 */
@Injectable()
export class AgentWebChatService {
  private readonly logger = new Logger(AgentWebChatService.name);

  constructor(
    private readonly repository: AgentsRepository,
    private readonly engine: AgentEngineService,
    private readonly rateLimit: RateLimitService,
  ) {}

  async status(slug: string) {
    const agent = await this.findAgent(slug);
    return agent
      ? { enabled: true, agentName: agent.name }
      : { enabled: false, agentName: null };
  }

  async messages(slug: string, session: string) {
    const agent = await this.requireAgent(slug);
    const conversation = await this.repository.findConversationByContact(
      agent.id,
      'WEB',
      contactKey(session),
    );
    if (!conversation) {
      return { botPaused: false, needsHuman: false, messages: [] };
    }
    const rows = await this.repository.recentMessages(
      conversation.id,
      HISTORY_LIMIT,
    );
    return {
      botPaused: conversation.bot_paused,
      needsHuman: conversation.needs_human,
      messages: rows.map((row) => ({
        id: row.id,
        role: row.role,
        content: row.content,
        createdAt: row.created_at,
      })),
    };
  }

  async send(slug: string, session: string, text: string, clientIp: string) {
    const agent = await this.requireAgent(slug);
    await this.rateLimit.consume({
      action: 'agent_web_chat_message',
      key: `${slug}:${clientIp}`,
      limit: MESSAGE_LIMIT,
      windowMs: MESSAGE_WINDOW_MS,
    });
    try {
      await this.engine.handleIncoming({
        agentId: agent.id,
        channel: 'WEB',
        contactKey: contactKey(session),
        text,
      });
    } catch (error) {
      // AI quota, rate limit or provider outage: hand over to a person instead
      // of leaving the visitor without an answer.
      this.logger.warn(
        `Web chat ${slug}: agent failed (${error instanceof Error ? error.message : 'error'})`,
      );
      const conversation = await this.repository.findConversationByContact(
        agent.id,
        'WEB',
        contactKey(session),
      );
      if (conversation) {
        await this.repository.addMessage(
          conversation.id,
          'assistant',
          FALLBACK_REPLY,
        );
        await this.repository.markNeedsHuman(conversation.id);
      }
    }
    return this.messages(slug, session);
  }

  private async findAgent(slug: string) {
    const companyId = await this.repository.findEnabledCatalogCompany(slug);
    if (!companyId) return null;
    return this.repository.findWebChatAgent(companyId);
  }

  private async requireAgent(slug: string) {
    const agent = await this.findAgent(slug);
    if (!agent) throw new NotFoundException('Chat no disponible.');
    return agent;
  }
}
