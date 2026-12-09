import type { ConfigService } from '@nestjs/config';

import type { AgentsRepository } from '../agents.repository';
import { AgentAlertService, toArgentineWaId } from './agent-alert.service';
import type { WhatsappCredentialsService } from './whatsapp-credentials.service';
import type { WhatsappClient } from './whatsapp.client';

const pampaAgent = {
  id: 'agent-1',
  whatsapp_phone_number_id: '1541141979079102',
  whatsapp_access_token_enc: null,
  whatsapp_app_secret_enc: null,
};
const alert = {
  contactKey: '5493511234567',
  contactName: 'Ale',
  lastMessage: 'Quiero hablar\ncon una persona',
};

function setup(
  options: {
    env?: Record<string, string>;
    lastUserAt?: Date | null;
    demoLastUserAt?: Date;
  } = {},
) {
  const env: Record<string, string> = {
    AGENT_ALERT_WHATSAPP: '541158696318',
    FRONTEND_URL: 'https://pampa-erp.com',
    ...options.env,
  };
  const config = { get: (key: string) => env[key] };
  const repository = {
    findContactConversation: jest.fn((agentId: string) => {
      const at =
        agentId === 'demo-agent' ? options.demoLastUserAt : options.lastUserAt;
      return Promise.resolve(
        at === undefined ? null : { last_user_message_at: at },
      );
    }),
    findDemoAgent: jest
      .fn()
      .mockResolvedValue({ id: 'demo-agent', names: ['Nova iCenter'] }),
  };
  const credentials = { accessTokenFor: jest.fn().mockReturnValue('token-1') };
  const client = {
    sendText: jest.fn().mockResolvedValue(undefined),
    sendTemplate: jest.fn().mockResolvedValue(undefined),
  };
  const service = new AgentAlertService(
    config as unknown as ConfigService,
    repository as unknown as AgentsRepository,
    credentials as unknown as WhatsappCredentialsService,
    client as unknown as WhatsappClient,
  );
  return { service, repository, client };
}

describe('AgentAlertService', () => {
  it('counts the window opened through the demo store agent on the shared number', async () => {
    const { service, repository, client } = setup({
      demoLastUserAt: new Date(),
    });
    await service.notifyEscalation(
      { ...pampaAgent, demo_company_id: 'company-nova' },
      alert,
    );

    expect(repository.findContactConversation).toHaveBeenCalledWith(
      'demo-agent',
      '5491158696318',
    );
    expect(client.sendText).toHaveBeenCalled();
    expect(client.sendTemplate).not.toHaveBeenCalled();
  });

  it('writes free-form text while the team member is inside the 24 h window', async () => {
    const { service, repository, client } = setup({ lastUserAt: new Date() });
    await service.notifyEscalation(pampaAgent, alert);

    expect(repository.findContactConversation).toHaveBeenCalledWith(
      'agent-1',
      '5491158696318',
    );
    expect(client.sendText).toHaveBeenCalledWith(
      'token-1',
      '1541141979079102',
      '5491158696318',
      expect.stringContaining('Ale (+5493511234567)'),
    );
    expect(client.sendTemplate).not.toHaveBeenCalled();
  });

  it('names the demo store and links to its inbox', async () => {
    const { service, client } = setup({ lastUserAt: new Date() });
    await service.notifyEscalation(pampaAgent, {
      ...alert,
      source: 'Nova iCenter (demo)',
      panelPath: '/dashboard/whatsapp',
    });
    expect(client.sendText).toHaveBeenCalledWith(
      'token-1',
      '1541141979079102',
      '5491158696318',
      expect.stringMatching(
        /Nova iCenter \(demo\)[\s\S]*\/dashboard\/whatsapp/,
      ),
    );
  });

  it('falls back to the approved template outside the window, on one line', async () => {
    const old = new Date(Date.now() - 25 * 60 * 60 * 1000);
    const { service, client } = setup({ lastUserAt: old });
    await service.notifyEscalation(pampaAgent, alert);

    expect(client.sendTemplate).toHaveBeenCalledWith(
      'token-1',
      '1541141979079102',
      '5491158696318',
      'aviso_atencion',
      'es_AR',
      ['Ale (+5493511234567)', 'Quiero hablar con una persona'],
    );
    expect(client.sendText).not.toHaveBeenCalled();
  });

  it("stays quiet without a number, for clients' own bots, and never throws", async () => {
    const off = setup({ env: { AGENT_ALERT_WHATSAPP: '' } });
    await off.service.notifyEscalation(pampaAgent, alert);
    expect(off.client.sendTemplate).not.toHaveBeenCalled();

    const client = setup();
    await client.service.notifyEscalation(
      { ...pampaAgent, whatsapp_access_token_enc: 'enc' },
      alert,
    );
    expect(client.client.sendTemplate).not.toHaveBeenCalled();

    const failing = setup();
    failing.client.sendTemplate.mockRejectedValue(new Error('132001'));
    await expect(
      failing.service.notifyEscalation(pampaAgent, alert),
    ).resolves.toBeUndefined();
  });

  it('stores Argentine mobiles in wa_id form', () => {
    expect(toArgentineWaId('541158696318')).toBe('5491158696318');
    expect(toArgentineWaId('5491158696318')).toBe('5491158696318');
  });
});
