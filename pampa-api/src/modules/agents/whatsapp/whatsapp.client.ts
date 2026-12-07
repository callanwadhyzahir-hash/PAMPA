import { Injectable, Logger } from '@nestjs/common';

import { WhatsappConfigService } from './whatsapp.config';

/** WhatsApp's hard limit for a text body. */
const MAX_TEXT_LENGTH = 4096;

/**
 * Argentina's mobile wa_id comes as 549XXXXXXXXXX, but the Cloud API only
 * delivers when "to" omits the 9 (54XXXXXXXXXX) — same quirk as Mexico's 521.
 */
export function toWhatsappRecipient(waId: string): string {
  const digits = waId.replace(/\D/g, '');
  if (digits.startsWith('549') && digits.length === 13) {
    return `54${digits.slice(3)}`;
  }
  if (digits.startsWith('521') && digits.length === 13) {
    return `52${digits.slice(3)}`;
  }
  return digits;
}

export function splitWhatsappText(text: string): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > MAX_TEXT_LENGTH) {
    const cut = rest.lastIndexOf('\n', MAX_TEXT_LENGTH);
    const at = cut > MAX_TEXT_LENGTH / 2 ? cut : MAX_TEXT_LENGTH;
    parts.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

export class WhatsappSendError extends Error {
  constructor(
    readonly status: number,
    readonly code?: number,
  ) {
    super(`WhatsApp send failed (status ${status}, code ${code ?? 'n/a'})`);
  }
}

@Injectable()
export class WhatsappClient {
  private readonly logger = new Logger(WhatsappClient.name);

  constructor(private readonly config: WhatsappConfigService) {}

  async sendText(phoneNumberId: string, waId: string, text: string) {
    for (const body of splitWhatsappText(text)) {
      await this.post(phoneNumberId, {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: toWhatsappRecipient(waId),
        type: 'text',
        text: { preview_url: false, body },
      });
    }
  }

  /** Blue ticks + typing indicator while the agent thinks. Best effort. */
  async markRead(phoneNumberId: string, messageId: string) {
    try {
      await this.post(phoneNumberId, {
        messaging_product: 'whatsapp',
        status: 'read',
        message_id: messageId,
        typing_indicator: { type: 'text' },
      });
    } catch {
      // Never block a reply on a read receipt.
    }
  }

  private async post(phoneNumberId: string, payload: unknown) {
    const response = await fetch(
      `https://graph.facebook.com/${this.config.graphVersion}/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.requireAccessToken()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: { code?: number };
      } | null;
      const error = new WhatsappSendError(response.status, body?.error?.code);
      this.logger.warn(error.message);
      throw error;
    }
  }
}
