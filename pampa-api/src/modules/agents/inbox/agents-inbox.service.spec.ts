import { BadRequestException, NotFoundException } from '@nestjs/common';

import type { SecurityAuditService } from '../../auth/audit/security-audit.service';
import type { SecurityContext } from '../../auth/types/security-context';
import type { AgentsRepository } from '../agents.repository';
import type { WhatsappCredentialsService } from '../whatsapp/whatsapp-credentials.service';
import {
  WhatsappSendError,
  type WhatsappClient,
} from '../whatsapp/whatsapp.client';
import { AgentsInboxService } from './agents-inbox.service';

const context = {
  companyId: 'company-1',
  userId: 'user-1',
  sessionId: 'session-1',
} as SecurityContext;

function conversation(overrides: Record<string, unknown> = {}) {
  return {
    id: 'conv-1',
    contact_key: '5491158696318',
    contact_name: 'Ana',
    needs_human: true,
    bot_paused: false,
    last_user_message_at: new Date(Date.now() - 60 * 60 * 1000),
    agent: {
      id: 'agent-1',
      whatsapp_phone_number_id: '999000111',
      whatsapp_access_token_enc: 'enc',
    },
    ...overrides,
  };
}

function setup(found: unknown = conversation()) {
  const repository = {
    findInboxConversation: jest.fn().mockResolvedValue(found),
    recentMessages: jest.fn().mockResolvedValue([]),
    addMessage: jest.fn().mockResolvedValue(true),
    setBotPaused: jest.fn().mockResolvedValue({}),
    setNeedsHuman: jest.fn().mockResolvedValue({}),
    findDemoHostAgent: jest.fn().mockResolvedValue({
      id: 'pampa-agent',
      whatsapp_phone_number_id: '555000999',
      whatsapp_access_token_enc: null,
    }),
  };
  const credentials = { accessTokenFor: jest.fn().mockReturnValue('token-1') };
  const whatsapp = { sendText: jest.fn().mockResolvedValue(undefined) };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const service = new AgentsInboxService(
    repository as unknown as AgentsRepository,
    credentials as unknown as WhatsappCredentialsService,
    whatsapp as unknown as WhatsappClient,
    audit as unknown as SecurityAuditService,
  );
  return { service, repository, whatsapp };
}

describe('AgentsInboxService', () => {
  it('scopes every conversation lookup to the session company', async () => {
    const { service, repository } = setup(null);
    await expect(
      service.messages({ companyId: context.companyId }, 'conv-x'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(repository.findInboxConversation).toHaveBeenCalledWith(
      { companyId: 'company-1' },
      'conv-x',
    );
  });

  it('lets the platform admin work on a single agent inbox', async () => {
    const { service, repository } = setup();
    await service.messages({ agentId: 'agent-1' }, 'conv-1');
    expect(repository.findInboxConversation).toHaveBeenCalledWith(
      { agentId: 'agent-1' },
      'conv-1',
    );
  });

  it('sends a manual reply from the client number and pauses the bot', async () => {
    const { service, repository, whatsapp } = setup();
    await service.reply(
      context,
      { companyId: context.companyId },
      'conv-1',
      '  Hola Ana, te atiendo yo  ',
    );

    expect(whatsapp.sendText).toHaveBeenCalledWith(
      'token-1',
      '999000111',
      '5491158696318',
      'Hola Ana, te atiendo yo',
    );
    expect(repository.addMessage).toHaveBeenCalledWith(
      'conv-1',
      'human',
      'Hola Ana, te atiendo yo',
    );
    expect(repository.setBotPaused).toHaveBeenCalledWith('conv-1', true);
    expect(repository.setNeedsHuman).toHaveBeenCalledWith('conv-1', false);
  });

  it("answers a demo store chat through its host agent's number", async () => {
    const { service, repository, whatsapp } = setup(
      conversation({
        agent: {
          id: 'store-agent',
          owner_company_id: 'company-1',
          whatsapp_phone_number_id: null,
          whatsapp_access_token_enc: null,
        },
      }),
    );
    await service.reply(
      context,
      { companyId: context.companyId },
      'conv-1',
      'Hola',
    );
    expect(repository.findDemoHostAgent).toHaveBeenCalledWith('company-1');
    expect(whatsapp.sendText).toHaveBeenCalledWith(
      'token-1',
      '555000999',
      '5491158696318',
      'Hola',
    );
  });

  it('refuses to reply outside the 24-hour window', async () => {
    const { service, whatsapp } = setup(
      conversation({
        last_user_message_at: new Date(Date.now() - 25 * 60 * 60 * 1000),
      }),
    );
    await expect(
      service.reply(
        context,
        { companyId: context.companyId },
        'conv-1',
        'Hola',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(whatsapp.sendText).not.toHaveBeenCalled();
  });

  it('stores nothing when WhatsApp rejects the message', async () => {
    const { service, repository, whatsapp } = setup();
    whatsapp.sendText.mockRejectedValue(new WhatsappSendError(400, 131047));
    await expect(
      service.reply(
        context,
        { companyId: context.companyId },
        'conv-1',
        'Hola',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.addMessage).not.toHaveBeenCalled();
  });
});
