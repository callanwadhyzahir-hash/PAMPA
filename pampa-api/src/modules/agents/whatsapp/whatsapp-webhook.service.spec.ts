import { AgentAlertService } from './agent-alert.service';
import type { AgentDemoRouter, DemoRoute } from './agent-demo-router';
import { createHmac } from 'node:crypto';

import type { AgentEngineService } from '../agent-engine.service';
import type { AgentsRepository } from '../agents.repository';
import { splitWhatsappText, toWhatsappRecipient } from './whatsapp.client';
import type { WhatsappClient } from './whatsapp.client';
import type { WhatsappConfigService } from './whatsapp.config';
import type { WhatsappCredentialsService } from './whatsapp-credentials.service';
import {
  extractFailedStatuses,
  extractMessages,
  WhatsappWebhookService,
  type WhatsappWebhookPayload,
} from './whatsapp-webhook.service';

function payload(
  message: Record<string, unknown>,
  phoneNumberId = '1543148082204989',
): WhatsappWebhookPayload {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        changes: [
          {
            field: 'messages',
            value: {
              metadata: { phone_number_id: phoneNumberId },
              contacts: [
                { wa_id: '5491158696318', profile: { name: 'Martín' } },
              ],
              messages: [{ id: 'wamid.1', from: '5491158696318', ...message }],
            },
          },
        ],
      },
    ],
  };
}

function setup(
  options: {
    agent?: unknown;
    exists?: boolean;
    reply?: unknown;
    token?: string | undefined;
    secrets?: string[];
    route?: DemoRoute;
  } = {},
) {
  const config = {
    verifyToken: 'verify-me',
    appSecret: 'app-secret',
  };
  const credentials = {
    accessTokenFor: jest
      .fn()
      .mockReturnValue('token' in options ? options.token : 'token-1'),
    appSecretsFor: jest
      .fn()
      .mockResolvedValue(options.secrets ?? ['app-secret']),
  };
  const client = {
    sendText: jest.fn().mockResolvedValue(undefined),
    markRead: jest.fn().mockResolvedValue(undefined),
  };
  const repository = {
    findAgentByWhatsappPhone: jest
      .fn()
      .mockResolvedValue(
        'agent' in options ? options.agent : { id: 'agent-1', is_active: true },
      ),
    messageExists: jest.fn().mockResolvedValue(options.exists ?? false),
  };
  const engine = {
    handleIncoming: jest.fn().mockImplementation(() =>
      options.reply instanceof Error
        ? Promise.reject(options.reply)
        : Promise.resolve(
            options.reply ?? {
              conversationId: 'conv-1',
              reply: '¡Hola Martín!',
              needsHuman: false,
              creditsUsed: 1,
            },
          ),
    ),
  };
  const alerts = { notifyEscalation: jest.fn().mockResolvedValue(undefined) };
  const demoRouter = {
    route: jest
      .fn()
      .mockResolvedValue(options.route ?? { agentId: 'agent-1', demo: false }),
  };
  const service = new WhatsappWebhookService(
    config as unknown as WhatsappConfigService,
    credentials as unknown as WhatsappCredentialsService,
    client as unknown as WhatsappClient,
    repository as unknown as AgentsRepository,
    engine as unknown as AgentEngineService,
    alerts as unknown as AgentAlertService,
    demoRouter as unknown as AgentDemoRouter,
  );
  return { service, client, repository, engine, credentials, alerts };
}

describe('WhatsApp webhook', () => {
  it('verifies the subscription only with the configured token', () => {
    const { service } = setup();
    expect(service.verifySubscription('subscribe', 'verify-me')).toBe(true);
    expect(service.verifySubscription('subscribe', 'wrong')).toBe(false);
    expect(service.verifySubscription('unsubscribe', 'verify-me')).toBe(false);
  });

  it('accepts only bodies signed with the app secret', async () => {
    const { service } = setup();
    const body = Buffer.from('{"object":"whatsapp_business_account"}');
    const signature = `sha256=${createHmac('sha256', 'app-secret').update(body).digest('hex')}`;
    await expect(service.isValidSignature(body, signature)).resolves.toBe(true);
    await expect(
      service.isValidSignature(Buffer.from('{}'), signature),
    ).resolves.toBe(false);
    await expect(service.isValidSignature(body, undefined)).resolves.toBe(
      false,
    );
    await expect(
      service.isValidSignature(Buffer.from('not json'), signature),
    ).resolves.toBe(false);
  });

  it("accepts a client app's signature, looking it up by the body's numbers", async () => {
    const { service, credentials } = setup({
      secrets: ['app-secret', 'client-secret'],
    });
    const body = Buffer.from(
      JSON.stringify(payload({ text: { body: 'Hola' } }, '999000111')),
    );
    const signature = `sha256=${createHmac('sha256', 'client-secret').update(body).digest('hex')}`;
    await expect(service.isValidSignature(body, signature)).resolves.toBe(true);
    expect(credentials.appSecretsFor).toHaveBeenCalledWith(['999000111']);
  });

  it('extracts text, button and interactive replies; media has no text', () => {
    expect(
      extractMessages(payload({ type: 'text', text: { body: 'Hola' } }))[0],
    ).toEqual({
      phoneNumberId: '1543148082204989',
      messageId: 'wamid.1',
      from: '5491158696318',
      contactName: 'Martín',
      text: 'Hola',
    });
    expect(
      extractMessages(
        payload({
          type: 'interactive',
          interactive: { button_reply: { title: 'Ver demo' } },
        }),
      )[0].text,
    ).toBe('Ver demo');
    expect(extractMessages(payload({ type: 'image' }))[0].text).toBeNull();
    expect(extractMessages({ object: 'page' })).toEqual([]);
  });

  it('extracts failed delivery statuses only', () => {
    const body: WhatsappWebhookPayload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                statuses: [
                  { id: 'wamid.ok', status: 'delivered' },
                  {
                    id: 'wamid.bad',
                    status: 'failed',
                    errors: [
                      { code: 131031, title: 'Business Account locked' },
                    ],
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    expect(extractFailedStatuses(body)).toEqual([
      {
        messageId: 'wamid.bad',
        code: 131031,
        title: 'Business Account locked',
      },
    ]);
  });

  it('answers a text message through the engine', async () => {
    const { service, client, engine } = setup();
    await service.process(payload({ type: 'text', text: { body: 'Hola' } }));

    expect(engine.handleIncoming).toHaveBeenCalledWith({
      agentId: 'agent-1',
      channel: 'WHATSAPP',
      contactKey: '5491158696318',
      contactName: 'Martín',
      text: 'Hola',
      externalId: 'wamid.1',
      note: undefined,
    });
    expect(client.sendText).toHaveBeenCalledWith(
      'token-1',
      '1543148082204989',
      '5491158696318',
      '¡Hola Martín!',
    );
  });

  it('alerts the team only when the message escalates the conversation', async () => {
    const calm = setup();
    await calm.service.process(payload({ text: { body: 'Hola' } }));
    expect(calm.alerts.notifyEscalation).not.toHaveBeenCalled();

    const escalated = setup({
      reply: {
        conversationId: 'conv-1',
        reply: 'Ya le aviso al equipo',
        needsHuman: true,
        escalated: true,
        creditsUsed: 1,
      },
    });
    await escalated.service.process(
      payload({ text: { body: 'Quiero hablar con alguien' } }),
    );
    expect(escalated.alerts.notifyEscalation).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'agent-1' }),
      {
        contactKey: '5491158696318',
        contactName: 'Martín',
        lastMessage: 'Quiero hablar con alguien',
      },
    );
    expect(escalated.client.sendText).toHaveBeenCalled();
  });

  it('lets the demo store agent answer on the shared number, alerting with the store', async () => {
    const { service, engine, client, alerts } = setup({
      route: {
        agentId: 'store-agent',
        demo: true,
        note: 'demo',
        storeName: 'Nova iCenter',
      },
      reply: {
        conversationId: 'conv-9',
        reply: 'Te paso con un vendedor',
        needsHuman: true,
        escalated: true,
        creditsUsed: 1,
      },
    });
    await service.process(payload({ text: { body: 'Hola Nova iCenter' } }));
    expect(engine.handleIncoming).toHaveBeenCalledWith(
      expect.objectContaining({ agentId: 'store-agent', note: 'demo' }),
    );
    expect(client.sendText).toHaveBeenCalledWith(
      'token-1',
      '1543148082204989',
      '5491158696318',
      'Te paso con un vendedor',
    );
    expect(alerts.notifyEscalation).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'agent-1' }),
      expect.objectContaining({
        source: 'Nova iCenter (demo)',
        panelPath: '/dashboard/whatsapp',
      }),
    );
  });

  it('does not answer without a token or while a person attends', async () => {
    const noToken = setup({ token: undefined });
    await noToken.service.process(payload({ text: { body: 'Hola' } }));
    expect(noToken.engine.handleIncoming).not.toHaveBeenCalled();

    const paused = setup({
      reply: {
        paused: true,
        reply: '',
        conversationId: 'c',
        needsHuman: true,
        creditsUsed: 0,
      },
    });
    await paused.service.process(payload({ text: { body: 'Hola' } }));
    expect(paused.client.sendText).not.toHaveBeenCalled();
  });

  it('ignores numbers with no active agent and already-handled messages', async () => {
    const none = setup({ agent: null });
    await none.service.process(payload({ text: { body: 'Hola' } }));
    expect(none.engine.handleIncoming).not.toHaveBeenCalled();

    const seen = setup({ exists: true });
    await seen.service.process(payload({ text: { body: 'Hola' } }));
    expect(seen.engine.handleIncoming).not.toHaveBeenCalled();
    expect(seen.client.sendText).not.toHaveBeenCalled();
  });

  it('does not reply to a duplicate the engine detected', async () => {
    const { service, client } = setup({
      reply: {
        duplicate: true,
        reply: '',
        conversationId: 'c',
        needsHuman: false,
        creditsUsed: 0,
      },
    });
    await service.process(payload({ text: { body: 'Hola' } }));
    expect(client.sendText).not.toHaveBeenCalled();
  });

  it('sends a fallback when the agent fails, and a hint for media', async () => {
    const failing = setup({ reply: new Error('quota') });
    await failing.service.process(payload({ text: { body: 'Hola' } }));
    expect(failing.client.sendText).toHaveBeenCalledWith(
      'token-1',
      '1543148082204989',
      '5491158696318',
      expect.stringContaining('alguien del equipo'),
    );

    const media = setup();
    await media.service.process(payload({ type: 'audio' }));
    expect(media.engine.handleIncoming).not.toHaveBeenCalled();
    expect(media.client.sendText).toHaveBeenCalledWith(
      'token-1',
      '1543148082204989',
      '5491158696318',
      expect.stringContaining('texto'),
    );
  });
});

describe('WhatsApp client helpers', () => {
  it('drops the mobile 9 for Argentina (and the 1 for Mexico)', () => {
    expect(toWhatsappRecipient('5491158696318')).toBe('541158696318');
    expect(toWhatsappRecipient('5215512345678')).toBe('525512345678');
    expect(toWhatsappRecipient('+1 555 632 4849')).toBe('15556324849');
  });

  it('splits long replies under the 4096-char limit', () => {
    const parts = splitWhatsappText('a'.repeat(5000));
    expect(parts).toHaveLength(2);
    expect(parts.every((part) => part.length <= 4096)).toBe(true);
  });
});
