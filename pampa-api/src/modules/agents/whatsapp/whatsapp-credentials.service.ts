import { Injectable, Logger } from '@nestjs/common';

import { AgentsRepository } from '../agents.repository';
import { AgentSecretCipher } from './agent-secret-cipher';
import { WhatsappConfigService } from './whatsapp.config';

interface AgentCredentialColumns {
  whatsapp_access_token_enc: string | null;
  whatsapp_app_secret_enc: string | null;
}

/**
 * Which token/app secret an agent uses: its client's own (encrypted on the
 * agent row) or, when it has none, PAMPA's global WHATSAPP_* values — that
 * keeps PAMPA's sales bot working with no row changes.
 */
@Injectable()
export class WhatsappCredentialsService {
  private readonly logger = new Logger(WhatsappCredentialsService.name);

  constructor(
    private readonly config: WhatsappConfigService,
    private readonly cipher: AgentSecretCipher,
    private readonly repository: AgentsRepository,
  ) {}

  accessTokenFor(agent: AgentCredentialColumns): string | undefined {
    if (agent.whatsapp_access_token_enc) {
      return this.safeDecrypt(agent.whatsapp_access_token_enc);
    }
    return this.config.globalAccessToken;
  }

  /**
   * App secrets that may have signed a webhook carrying these numbers: each
   * client app signs with its own secret, PAMPA's app with the global one.
   */
  async appSecretsFor(phoneNumberIds: string[]): Promise<string[]> {
    const secrets = new Set<string>();
    if (this.config.appSecret) secrets.add(this.config.appSecret);
    if (phoneNumberIds.length > 0) {
      const agents =
        await this.repository.findAgentSecretsByWhatsappPhones(phoneNumberIds);
      for (const agent of agents) {
        if (!agent.whatsapp_app_secret_enc) continue;
        const secret = this.safeDecrypt(agent.whatsapp_app_secret_enc);
        if (secret) secrets.add(secret);
      }
    }
    return [...secrets];
  }

  encrypt(value: string): string {
    return this.cipher.encrypt(value);
  }

  private safeDecrypt(payload: string): string | undefined {
    try {
      return this.cipher.decrypt(payload);
    } catch {
      this.logger.error('Could not decrypt a client WhatsApp credential.');
      return undefined;
    }
  }
}
