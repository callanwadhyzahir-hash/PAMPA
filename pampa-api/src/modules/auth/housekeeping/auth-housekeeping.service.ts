import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';

import { PrismaService } from '../../../database/prisma.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const PURGE_EVERY_MS = 6 * 60 * 60 * 1000;
const FIRST_RUN_DELAY_MS = 2 * 60 * 1000;

/**
 * Sessions are kept 30 days past expiry, so a replayed old refresh token still
 * hits the family-revocation path for a while before it becomes plain INVALID.
 */
export const SESSION_GRACE_DAYS = 30;
/** Expired one-time tokens are useless; a week keeps recent ones for support. */
export const TOKEN_GRACE_DAYS = 7;
/** Every rate-limit window is at most an hour; a day-idle bucket is dead. */
export const RATE_LIMIT_IDLE_DAYS = 1;

/**
 * Deletes auth rows that can no longer be used: expired sessions, expired
 * password-reset and email-verification tokens, and idle rate-limit buckets.
 * security_event (the audit trail) is never touched; its session FK is SET NULL.
 * Runs in-process like AgentRetentionService; the deletes are idempotent.
 */
@Injectable()
export class AuthHousekeepingService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(AuthHousekeepingService.name);
  private timers: NodeJS.Timeout[] = [];

  constructor(private readonly prisma: PrismaService) {}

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
    const before = (days: number) => new Date(now.getTime() - days * DAY_MS);
    try {
      const sessions = await this.prisma.session.deleteMany({
        where: { expires_at: { lt: before(SESSION_GRACE_DAYS) } },
      });
      const passwordResets = await this.prisma.password_reset_token.deleteMany({
        where: { expires_at: { lt: before(TOKEN_GRACE_DAYS) } },
      });
      const emailVerifications =
        await this.prisma.email_verification_token.deleteMany({
          where: { expires_at: { lt: before(TOKEN_GRACE_DAYS) } },
        });
      const rateLimitBuckets = await this.prisma.rate_limit_bucket.deleteMany({
        where: {
          updated_at: { lt: before(RATE_LIMIT_IDLE_DAYS) },
          OR: [{ blocked_until: null }, { blocked_until: { lt: now } }],
        },
      });
      const result = {
        sessions: sessions.count,
        passwordResets: passwordResets.count,
        emailVerifications: emailVerifications.count,
        rateLimitBuckets: rateLimitBuckets.count,
      };
      if (Object.values(result).some((count) => count > 0)) {
        this.logger.log(`Auth housekeeping purge: ${JSON.stringify(result)}`);
      }
      return result;
    } catch (error) {
      this.logger.error(
        'Auth housekeeping purge failed',
        error instanceof Error ? error.stack : String(error),
      );
      return null;
    }
  }
}
