import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * WhatsApp Cloud API settings, read once at boot. Missing values never break
 * the boot: the webhook just refuses to verify/answer until they are set.
 * These are PAMPA's own app values; a client agent brings its own token and
 * app secret (encrypted on the agent row, see WhatsappCredentialsService).
 * Tokens are never logged or returned.
 */
@Injectable()
export class WhatsappConfigService {
  readonly verifyToken?: string;
  readonly appSecret?: string;
  private readonly accessToken?: string;
  readonly graphVersion: string;

  constructor(config: ConfigService) {
    this.verifyToken = config.get<string>('WHATSAPP_VERIFY_TOKEN') || undefined;
    this.appSecret = config.get<string>('WHATSAPP_APP_SECRET') || undefined;
    this.accessToken = config.get<string>('WHATSAPP_ACCESS_TOKEN') || undefined;
    this.graphVersion = config.get<string>('WHATSAPP_GRAPH_VERSION') || 'v25.0';
  }

  /** PAMPA's own token, used by agents without client credentials. */
  get globalAccessToken(): string | undefined {
    return this.accessToken;
  }
}
