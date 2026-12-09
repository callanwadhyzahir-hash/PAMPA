import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { AgentsRepository } from '../agents.repository';
import { WhatsappCredentialsService } from './whatsapp-credentials.service';
import { WhatsappClient } from './whatsapp.client';

/** WhatsApp lets a business write freely only within 24 h of the person's last message. */
const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;
const DEFAULT_TEMPLATE = 'aviso_atencion';
const TEMPLATE_LANGUAGE = 'es_AR';
const PREVIEW_CHARS = 180;

interface AlertAgent {
  id: string;
  whatsapp_phone_number_id: string | null;
  whatsapp_access_token_enc: string | null;
  whatsapp_app_secret_enc: string | null;
  /** Set when the number is shared with a demo store's agent (AgentDemoRouter). */
  demo_company_id?: string | null;
}

export interface EscalationAlert {
  contactKey: string;
  contactName: string | null;
  lastMessage: string;
  /** Which bot handed off when the number is shared, e.g. "Nova iCenter (demo)". */
  source?: string;
  /** Where to answer; defaults to the admin agents page. */
  panelPath?: string;
}

/** wa_id form of an Argentine mobile (549…), the way conversations store contacts. */
export function toArgentineWaId(digits: string): string {
  if (
    digits.startsWith('54') &&
    !digits.startsWith('549') &&
    digits.length === 12
  ) {
    return `549${digits.slice(2)}`;
  }
  return digits;
}

/** Template parameters can't carry new lines, tabs or long runs of spaces. */
function oneLine(text: string, max: number) {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/**
 * Pings PAMPA's team on WhatsApp when its own sales bot hands a conversation
 * to a person (AGENT_ALERT_WHATSAPP = the team member's number). Sent from the
 * agent's number: free-form text while the team member is inside the 24 h
 * window with that number, otherwise the approved utility template
 * (AGENT_ALERT_TEMPLATE, default "aviso_atencion"). Only for agents on PAMPA's
 * global credentials: a client's bot never writes to PAMPA's team. Best
 * effort: a failed alert is logged, never breaks the customer's reply.
 */
@Injectable()
export class AgentAlertService {
  private readonly logger = new Logger(AgentAlertService.name);
  private readonly alertWaId: string | null;
  private readonly template: string;
  private readonly panelUrl: string;
  private readonly frontendUrl: string;

  constructor(
    config: ConfigService,
    private readonly repository: AgentsRepository,
    private readonly credentials: WhatsappCredentialsService,
    private readonly client: WhatsappClient,
  ) {
    const digits = (config.get<string>('AGENT_ALERT_WHATSAPP') ?? '').replace(
      /\D/g,
      '',
    );
    this.alertWaId = digits.length >= 10 ? toArgentineWaId(digits) : null;
    this.template =
      config.get<string>('AGENT_ALERT_TEMPLATE')?.trim() || DEFAULT_TEMPLATE;
    const frontend = (
      config.get<string>('FRONTEND_URL') || 'https://pampa-erp.com'
    ).replace(/\/+$/, '');
    this.frontendUrl = frontend;
    this.panelUrl = `${frontend}/admin/agents`;
  }

  async notifyEscalation(agent: AlertAgent, alert: EscalationAlert) {
    if (!this.alertWaId || !agent.whatsapp_phone_number_id) return;
    if (agent.whatsapp_access_token_enc) return; // a client's own bot
    const accessToken = this.credentials.accessTokenFor(agent);
    if (!accessToken) return;

    const contact = alert.contactName
      ? `${oneLine(alert.contactName, 60)} (+${alert.contactKey})`
      : `+${alert.contactKey}`;
    const who = alert.source
      ? `${contact} · ${oneLine(alert.source, 60)}`
      : contact;
    const panelUrl = alert.panelPath
      ? `${this.frontendUrl}${alert.panelPath}`
      : this.panelUrl;
    const preview = oneLine(alert.lastMessage, PREVIEW_CHARS);

    try {
      const open = await this.isWindowOpen(agent);
      if (open) {
        await this.client.sendText(
          accessToken,
          agent.whatsapp_phone_number_id,
          this.alertWaId,
          `🔔 *${who}* necesita que lo atiendas.\n\nÚltimo mensaje: "${preview}"\n\nRespondé desde ${panelUrl}`,
        );
      } else {
        await this.client.sendTemplate(
          accessToken,
          agent.whatsapp_phone_number_id,
          this.alertWaId,
          this.template,
          TEMPLATE_LANGUAGE,
          [who, preview],
        );
      }
    } catch (error) {
      this.logger.warn(
        `Escalation alert not delivered: ${error instanceof Error ? error.message : 'unknown'}`,
      );
    }
  }

  /**
   * The 24 h window belongs to the number, not to one agent: when the number
   * is shared with a demo store, the team member's last message may be stored
   * under the demo agent's conversation.
   */
  private async isWindowOpen(agent: AlertAgent) {
    const demo = agent.demo_company_id
      ? await this.repository.findDemoAgent({
          id: agent.id,
          demo_company_id: agent.demo_company_id,
        })
      : null;
    const agentIds = demo ? [agent.id, demo.id] : [agent.id];
    const windows = await Promise.all(
      agentIds.map((id) =>
        this.repository.findContactConversation(id, this.alertWaId!),
      ),
    );
    return windows.some(
      (window) =>
        window?.last_user_message_at != null &&
        Date.now() - window.last_user_message_at.getTime() < SERVICE_WINDOW_MS,
    );
  }
}
