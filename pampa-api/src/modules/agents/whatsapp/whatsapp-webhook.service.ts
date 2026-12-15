import { Injectable, Logger } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';

import { AgentEngineService } from '../agent-engine.service';
import { AgentsRepository } from '../agents.repository';
import { AgentAlertService } from './agent-alert.service';
import { AgentDemoRouter } from './agent-demo-router';
import { repairIdFromCallback } from './repair-notice.service';
import { WhatsappCredentialsService } from './whatsapp-credentials.service';
import { WhatsappClient } from './whatsapp.client';
import { WhatsappConfigService } from './whatsapp.config';

/** Subset of the Cloud API webhook payload PAMPA reads. */
export interface WhatsappWebhookPayload {
  object?: string;
  entry?: {
    changes?: {
      field?: string;
      value?: {
        metadata?: { phone_number_id?: string };
        contacts?: { wa_id?: string; profile?: { name?: string } }[];
        messages?: {
          id?: string;
          from?: string;
          type?: string;
          text?: { body?: string };
          button?: { text?: string };
          interactive?: {
            button_reply?: { title?: string };
            list_reply?: { title?: string };
          };
        }[];
        statuses?: {
          id?: string;
          status?: string;
          biz_opaque_callback_data?: string;
          errors?: { code?: number; title?: string }[];
        }[];
      };
    }[];
  }[];
}

export interface IncomingWhatsappMessage {
  phoneNumberId: string;
  messageId: string;
  from: string;
  contactName?: string;
  /** null for media/unsupported types. */
  text: string | null;
}

const UNSUPPORTED_REPLY =
  'Por ahora solo puedo leer mensajes de texto. ¿Me lo escribís?';
const FAILURE_REPLY =
  'Perdón, tuve un problema para responderte. En un rato te escribe alguien del equipo.';

interface FailedStatus {
  messageId: string;
  code?: number;
  title?: string;
  callbackData?: string;
}

/** Failed delivery receipts (status "failed"), without any message text. */
export function extractFailedStatuses(
  payload: WhatsappWebhookPayload,
): FailedStatus[] {
  if (payload?.object !== 'whatsapp_business_account') return [];
  const result: FailedStatus[] = [];
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== 'messages') continue;
      for (const status of change.value?.statuses ?? []) {
        if (status.status !== 'failed' || !status.id) continue;
        const error = status.errors?.[0];
        result.push({
          messageId: status.id,
          code: error?.code,
          title: error?.title,
          ...(status.biz_opaque_callback_data
            ? { callbackData: status.biz_opaque_callback_data }
            : {}),
        });
      }
    }
  }
  return result;
}

/** Every phone_number_id a webhook body mentions (messages or statuses). */
export function extractPhoneNumberIds(
  payload: WhatsappWebhookPayload,
): string[] {
  if (payload?.object !== 'whatsapp_business_account') return [];
  const ids = new Set<string>();
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const id = change.value?.metadata?.phone_number_id;
      if (typeof id === 'string' && id) ids.add(id);
    }
  }
  return [...ids];
}

export function extractMessages(
  payload: WhatsappWebhookPayload,
): IncomingWhatsappMessage[] {
  if (payload?.object !== 'whatsapp_business_account') return [];
  const result: IncomingWhatsappMessage[] = [];
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== 'messages') continue;
      const value = change.value;
      const phoneNumberId = value?.metadata?.phone_number_id;
      if (!phoneNumberId) continue;
      for (const message of value?.messages ?? []) {
        if (!message.id || !message.from) continue;
        const contact = value?.contacts?.find(
          (item) => item.wa_id === message.from,
        );
        const text =
          message.text?.body ??
          message.button?.text ??
          message.interactive?.button_reply?.title ??
          message.interactive?.list_reply?.title ??
          null;
        result.push({
          phoneNumberId,
          messageId: message.id,
          from: message.from,
          contactName: contact?.profile?.name,
          text: text?.trim() ? text : null,
        });
      }
    }
  }
  return result;
}

@Injectable()
export class WhatsappWebhookService {
  private readonly logger = new Logger(WhatsappWebhookService.name);

  constructor(
    private readonly config: WhatsappConfigService,
    private readonly credentials: WhatsappCredentialsService,
    private readonly client: WhatsappClient,
    private readonly repository: AgentsRepository,
    private readonly engine: AgentEngineService,
    private readonly alerts: AgentAlertService,
    private readonly demoRouter: AgentDemoRouter,
  ) {}

  /** Meta's subscription handshake (GET hub.mode=subscribe). */
  verifySubscription(mode?: string, token?: string): boolean {
    return (
      mode === 'subscribe' &&
      Boolean(this.config.verifyToken) &&
      typeof token === 'string' &&
      safeEqual(token, this.config.verifyToken!)
    );
  }

  /**
   * X-Hub-Signature-256 = sha256 HMAC of the raw body with the app secret of
   * the app that sent it: PAMPA's own, or the client app that owns one of the
   * numbers in the body. The body is only parsed to pick candidate secrets;
   * nothing in it is trusted until one of them matches.
   */
  async isValidSignature(
    rawBody: Buffer | undefined,
    header?: string,
  ): Promise<boolean> {
    if (!rawBody || !header?.startsWith('sha256=')) return false;
    let phoneNumberIds: string[] = [];
    try {
      phoneNumberIds = extractPhoneNumberIds(
        JSON.parse(rawBody.toString('utf8')) as WhatsappWebhookPayload,
      );
    } catch {
      return false;
    }
    const received = header.slice('sha256='.length);
    const secrets = await this.credentials.appSecretsFor(phoneNumberIds);
    return secrets.some((secret) =>
      safeEqual(
        received,
        createHmac('sha256', secret).update(rawBody).digest('hex'),
      ),
    );
  }

  /** Runs after the webhook already answered 200 — never throws. */
  async process(payload: WhatsappWebhookPayload): Promise<void> {
    for (const failed of extractFailedStatuses(payload)) {
      this.logger.warn(
        `WhatsApp delivery failed: code=${failed.code ?? '?'} ${failed.title ?? ''}`.trim(),
      );
      const repairId = repairIdFromCallback(failed.callbackData);
      if (!repairId) continue;
      try {
        await this.repository.recordRepairNoticeFailure(repairId);
      } catch {
        this.logger.error('Could not record a failed repair notice.');
      }
    }
    for (const message of extractMessages(payload)) {
      try {
        await this.handle(message);
      } catch (error) {
        this.logger.error(
          `WhatsApp message handling failed: ${error instanceof Error ? error.constructor.name : 'unknown'}`,
        );
      }
    }
  }

  private async handle(message: IncomingWhatsappMessage) {
    const agent = await this.repository.findAgentByWhatsappPhone(
      message.phoneNumberId,
    );
    if (!agent || !agent.is_active) return;
    const accessToken = this.credentials.accessTokenFor(agent);
    if (!accessToken) {
      this.logger.warn(
        'WhatsApp message received but the agent has no access token.',
      );
      return;
    }
    if (await this.repository.messageExists(message.messageId)) return;

    void this.client.markRead(
      accessToken,
      message.phoneNumberId,
      message.messageId,
    );

    if (message.text === null) {
      await this.client.sendText(
        accessToken,
        message.phoneNumberId,
        message.from,
        UNSUPPORTED_REPLY,
      );
      return;
    }

    let reply: string;
    try {
      // The number may be shared with a demo store's agent (see AgentDemoRouter).
      const route = await this.demoRouter.route(
        agent,
        message.from,
        message.text,
      );
      const result = await this.engine.handleIncoming({
        agentId: route.agentId,
        channel: 'WHATSAPP',
        contactKey: message.from,
        contactName: message.contactName,
        text: message.text,
        externalId: message.messageId,
        note: route.note,
      });
      if (result.escalated) {
        // Sent from the number's own agent; a demo hand-off says which store
        // and points to the demo company's inbox.
        void this.alerts.notifyEscalation(agent, {
          contactKey: message.from,
          contactName: message.contactName ?? null,
          lastMessage: message.text,
          ...(route.demo
            ? {
                source: `${route.storeName ?? 'Tienda'} (demo)`,
                panelPath: '/dashboard/whatsapp',
              }
            : {}),
        });
      }
      if (result.duplicate || result.paused) return;
      reply = result.reply;
    } catch (error) {
      this.logger.warn(
        `Agent turn failed for WhatsApp message: ${error instanceof Error ? error.constructor.name : 'unknown'}`,
      );
      reply = FAILURE_REPLY;
    }
    await this.client.sendText(
      accessToken,
      message.phoneNumberId,
      message.from,
      reply,
    );
  }
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
