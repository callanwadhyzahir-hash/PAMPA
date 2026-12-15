import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { AgentsRepository } from '../agents.repository';
import { WhatsappCredentialsService } from './whatsapp-credentials.service';
import { WhatsappClient } from './whatsapp.client';

const TEMPLATE_LANGUAGE = 'es_AR';
const CALLBACK_PREFIX = 'repair:';

export interface RepairIntakeNotice {
  orderId: string;
  companyId: string;
  shopName: string;
  customerName: string;
  customerPhone: string | null;
  device: string;
  orderNumber: string;
  trackingToken: string;
}

/**
 * wa_id of a phone typed at the counter: "11 2345-6789", "011 15 2345 6789"
 * or "+54 9 11 2345 6789" → 5491123456789. Null when the area code is missing
 * or it can't be a mobile: better not to send than to write to a stranger.
 */
export function phoneToWaId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, '');
  const international = raw.trim().startsWith('+') || digits.startsWith('00');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (international && !digits.startsWith('54')) {
    return digits.length >= 10 && digits.length <= 15 ? digits : null;
  }
  if (digits.startsWith('54') && digits.length >= 12) digits = digits.slice(2);
  if (digits.startsWith('9') && digits.length === 11) digits = digits.slice(1);
  digits = digits.replace(/^0/, '');
  if (digits.length === 12) {
    digits = digits.replace(/^(\d{2,4}?)15(\d{6,8})$/, '$1$2');
  }
  return digits.length === 10 ? `549${digits}` : null;
}

/** Order id carried by a delivery status of this notice, if it is one. */
export function repairIdFromCallback(data: string | undefined): string | null {
  const id = data?.startsWith(CALLBACK_PREFIX)
    ? data.slice(CALLBACK_PREFIX.length)
    : '';
  return /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}

const oneLine = (text: string, max: number) =>
  text.replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * Sends the tracking link to the customer as soon as the order is created.
 * The customer never wrote first, so WhatsApp only allows an approved utility
 * template: REPAIR_TRACKING_TEMPLATE (unset = feature off, the counter keeps
 * the one-tap wa.me button). Uses the shop's own number when it has one,
 * otherwise PAMPA's. Never throws.
 */
@Injectable()
export class RepairNoticeService {
  private readonly logger = new Logger(RepairNoticeService.name);
  private readonly template: string | null;
  private readonly frontendUrl: string;

  constructor(
    config: ConfigService,
    private readonly repository: AgentsRepository,
    private readonly credentials: WhatsappCredentialsService,
    private readonly client: WhatsappClient,
  ) {
    this.template =
      config.get<string>('REPAIR_TRACKING_TEMPLATE')?.trim() || null;
    this.frontendUrl = (
      config.get<string>('FRONTEND_URL') || 'https://pampa-erp.com'
    ).replace(/\/+$/, '');
  }

  /** true = accepted by Meta, false = rejected, null = not attempted. */
  async sendIntake(notice: RepairIntakeNotice): Promise<boolean | null> {
    const waId = phoneToWaId(notice.customerPhone);
    if (!this.template || !waId) return null;
    try {
      const agent = await this.repository.findNoticeSender(notice.companyId);
      const accessToken = agent && this.credentials.accessTokenFor(agent);
      if (!agent?.whatsapp_phone_number_id || !accessToken) return null;
      await this.client.sendTemplate(
        accessToken,
        agent.whatsapp_phone_number_id,
        waId,
        this.template,
        TEMPLATE_LANGUAGE,
        [
          oneLine(notice.customerName, 60).split(' ')[0],
          oneLine(notice.device, 80),
          oneLine(notice.shopName, 80),
          notice.orderNumber,
          `${this.frontendUrl}/r/${notice.trackingToken}`,
        ],
        `${CALLBACK_PREFIX}${notice.orderId}`,
      );
      return true;
    } catch (error) {
      this.logger.warn(
        `Repair tracking notice not sent: ${error instanceof Error ? error.message : 'unknown'}`,
      );
      return false;
    }
  }
}
