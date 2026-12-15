import type { ConfigService } from '@nestjs/config';

import {
  TRACKING_FAILED_NOTE,
  TRACKING_SENT_NOTE,
  trackingNotice,
} from '../../apple/shared/tracking-notice';
import type { AgentsRepository } from '../agents.repository';
import {
  phoneToWaId,
  repairIdFromCallback,
  RepairNoticeService,
} from './repair-notice.service';
import type { WhatsappCredentialsService } from './whatsapp-credentials.service';
import type { WhatsappClient } from './whatsapp.client';

const ORDER_ID = '0b0f3c86-6f0e-4b4e-9a52-0c5d5f1f8a11';

describe('phoneToWaId', () => {
  it.each([
    ['11 2345-6789', '5491123456789'],
    ['011 15 2345 6789', '5491123456789'],
    ['0383 15 482-8143', '5493834828143'],
    ['+54 9 11 2345 6789', '5491123456789'],
    ['541123456789', '5491123456789'],
    ['+598 94 123 456', '59894123456'],
  ])('%s', (raw, expected) => expect(phoneToWaId(raw)).toBe(expected));

  it('rejects numbers without area code', () => {
    expect(phoneToWaId('2345-6789')).toBeNull();
    expect(phoneToWaId(null)).toBeNull();
  });
});

describe('RepairNoticeService', () => {
  const notice = {
    orderId: ORDER_ID,
    companyId: 'company',
    shopName: 'Pampa Fix',
    customerName: 'Ana  Pérez',
    customerPhone: '11 2345 6789',
    device: 'Samsung Galaxy A54',
    orderNumber: 'OS-000123',
    trackingToken: 'tok',
  };
  const sendTemplate = jest.fn();
  const build = (template?: string) =>
    new RepairNoticeService(
      {
        get: (key: string) =>
          key === 'REPAIR_TRACKING_TEMPLATE' ? template : undefined,
      } as unknown as ConfigService,
      {
        findNoticeSender: () =>
          Promise.resolve({ whatsapp_phone_number_id: 'phone' }),
      } as unknown as AgentsRepository,
      {
        accessTokenFor: () => 'token',
      } as unknown as WhatsappCredentialsService,
      { sendTemplate } as unknown as WhatsappClient,
    );

  beforeEach(() => sendTemplate.mockReset());

  it('does nothing until the template is configured', async () => {
    await expect(build().sendIntake(notice)).resolves.toBeNull();
    expect(sendTemplate).not.toHaveBeenCalled();
  });

  it('sends the tracking link and tags the message with the order', async () => {
    await expect(build('orden').sendIntake(notice)).resolves.toBe(true);
    expect(sendTemplate).toHaveBeenCalledWith(
      'token',
      'phone',
      '5491123456789',
      'orden',
      'es_AR',
      [
        'Ana',
        'Samsung Galaxy A54',
        'Pampa Fix',
        'OS-000123',
        'https://pampa-erp.com/r/tok',
      ],
      `repair:${ORDER_ID}`,
    );
  });

  it('reports a rejected message without throwing', async () => {
    sendTemplate.mockRejectedValue(new Error('rejected'));
    await expect(build('orden').sendIntake(notice)).resolves.toBe(false);
  });
});

it('reads the order back from a delivery status', () => {
  expect(repairIdFromCallback(`repair:${ORDER_ID}`)).toBe(ORDER_ID);
  expect(repairIdFromCallback('repair:nope')).toBeNull();
  expect(repairIdFromCallback(undefined)).toBeNull();
});

it('a delivery failure wins over the accepted message', () => {
  expect(trackingNotice([])).toBeNull();
  expect(trackingNotice([{ note: TRACKING_SENT_NOTE }])).toBe('SENT');
  expect(
    trackingNotice([
      { note: TRACKING_SENT_NOTE },
      { note: TRACKING_FAILED_NOTE },
    ]),
  ).toBe('FAILED');
});
