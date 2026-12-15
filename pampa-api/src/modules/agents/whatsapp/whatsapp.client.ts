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
    /** Meta's own error text — safe to show an admin, never contains the token. */
    readonly metaMessage?: string,
  ) {
    super(`WhatsApp request failed (status ${status}, code ${code ?? 'n/a'})`);
  }
}

export interface WhatsappPhoneInfo {
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  nameStatus: string | null;
  qualityRating: string | null;
  codeVerificationStatus: string | null;
}

/**
 * Thin Cloud API client. Every call takes the access token explicitly: each
 * agent sends with its own client's token (or PAMPA's global one).
 */
@Injectable()
export class WhatsappClient {
  private readonly logger = new Logger(WhatsappClient.name);

  constructor(private readonly config: WhatsappConfigService) {}

  async sendText(
    accessToken: string,
    phoneNumberId: string,
    waId: string,
    text: string,
  ) {
    for (const body of splitWhatsappText(text)) {
      await this.post(accessToken, `${phoneNumberId}/messages`, {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: toWhatsappRecipient(waId),
        type: 'text',
        text: { preview_url: false, body },
      });
    }
  }

  /**
   * Approved template message: the only way to write to someone outside the
   * 24 h service window. Body parameters are plain text (no new lines).
   */
  async sendTemplate(
    accessToken: string,
    phoneNumberId: string,
    waId: string,
    name: string,
    languageCode: string,
    bodyParameters: string[],
    /** Echoed back in this message's delivery statuses. */
    callbackData?: string,
  ) {
    await this.post(accessToken, `${phoneNumberId}/messages`, {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: toWhatsappRecipient(waId),
      type: 'template',
      ...(callbackData ? { biz_opaque_callback_data: callbackData } : {}),
      template: {
        name,
        language: { code: languageCode },
        components: [
          {
            type: 'body',
            parameters: bodyParameters.map((text) => ({ type: 'text', text })),
          },
        ],
      },
    });
  }

  /** Blue ticks + typing indicator while the agent thinks. Best effort. */
  async markRead(
    accessToken: string,
    phoneNumberId: string,
    messageId: string,
  ) {
    try {
      await this.post(accessToken, `${phoneNumberId}/messages`, {
        messaging_product: 'whatsapp',
        status: 'read',
        message_id: messageId,
        typing_indicator: { type: 'text' },
      });
    } catch {
      // Never block a reply on a read receipt.
    }
  }

  /** Reads the number's public profile — doubles as a token check. */
  async getPhoneNumber(
    accessToken: string,
    phoneNumberId: string,
  ): Promise<WhatsappPhoneInfo> {
    const fields =
      'display_phone_number,verified_name,name_status,quality_rating,code_verification_status';
    const body = (await this.request(
      accessToken,
      'GET',
      `${phoneNumberId}?fields=${fields}`,
    )) as Record<string, unknown>;
    const text = (key: string) =>
      typeof body[key] === 'string' ? body[key] : null;
    return {
      displayPhoneNumber: text('display_phone_number'),
      verifiedName: text('verified_name'),
      nameStatus: text('name_status'),
      qualityRating: text('quality_rating'),
      codeVerificationStatus: text('code_verification_status'),
    };
  }

  /** Subscribes the token's app to the WABA so its webhook gets messages. */
  async subscribeApp(accessToken: string, wabaId: string) {
    await this.post(accessToken, `${wabaId}/subscribed_apps`, {});
  }

  private post(accessToken: string, path: string, payload: unknown) {
    return this.request(accessToken, 'POST', path, payload);
  }

  private async request(
    accessToken: string,
    method: 'GET' | 'POST',
    path: string,
    payload?: unknown,
  ): Promise<unknown> {
    const [resource, query] = path.split('?');
    const url = `https://graph.facebook.com/${this.config.graphVersion}/${resource
      .split('/')
      .map(encodeURIComponent)
      .join('/')}${query ? `?${query}` : ''}`;
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(payload === undefined
          ? {}
          : { 'Content-Type': 'application/json' }),
      },
      body: payload === undefined ? undefined : JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await response.json().catch(() => null)) as {
      error?: { code?: number; message?: string };
    } | null;
    if (!response.ok) {
      const error = new WhatsappSendError(
        response.status,
        body?.error?.code,
        body?.error?.message,
      );
      this.logger.warn(error.message);
      throw error;
    }
    return body;
  }
}
