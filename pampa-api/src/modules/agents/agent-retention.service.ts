import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';

import { AgentsRepository } from './agents.repository';

/** Agent chats are kept 90 days (privacy policy, section "Asistente de WhatsApp"). */
export const AGENT_RETENTION_DAYS = 90;
const PURGE_EVERY_MS = 6 * 60 * 60 * 1000;
const FIRST_RUN_DELAY_MS = 60 * 1000;

/**
 * Deletes agent messages and idle conversations past the retention window.
 * Runs in-process (no scheduler in this API); the deletes are idempotent, so
 * overlapping runs across replicas are harmless.
 */
@Injectable()
export class AgentRetentionService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(AgentRetentionService.name);
  private timers: NodeJS.Timeout[] = [];

  constructor(private readonly repository: AgentsRepository) {}

  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test') return;
    const first = setTimeout(() => void this.purge(), FIRST_RUN_DELAY_MS);
    const every = setInterval(() => void this.purge(), PURGE_EVERY_MS);
    first.unref();
    every.unref();
    this.timers = [first, every];
  }

  onApplicationShutdown() {
    this.timers.forEach((timer) => clearTimeout(timer));
  }

  async purge(now = new Date()) {
    const cutoff = new Date(
      now.getTime() - AGENT_RETENTION_DAYS * 24 * 60 * 60 * 1000,
    );
    try {
      const result = await this.repository.purgeOlderThan(cutoff);
      if (result.messages || result.conversations) {
        this.logger.log(
          `Agent retention purge: ${result.messages} messages, ${result.conversations} conversations`,
        );
      }
      return result;
    } catch (error) {
      this.logger.error(
        'Agent retention purge failed',
        error instanceof Error ? error.stack : String(error),
      );
      return null;
    }
  }
}
