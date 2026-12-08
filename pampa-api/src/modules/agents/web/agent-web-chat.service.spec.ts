import { NotFoundException } from '@nestjs/common';

import type { RateLimitService } from '../../auth/rate-limit/rate-limit.service';
import type { AgentEngineService } from '../agent-engine.service';
import type { AgentsRepository } from '../agents.repository';
import { AgentWebChatService } from './agent-web-chat.service';

const SESSION = 'abcdefghijklmnopqrstuv';

function setup(options: { agent?: unknown; engineFails?: boolean } = {}) {
  const conversation = { id: 'conv-1', bot_paused: false, needs_human: false };
  const repository = {
    findEnabledCatalogCompany: jest.fn().mockResolvedValue('company-1'),
    findWebChatAgent: jest
      .fn()
      .mockResolvedValue(
        'agent' in options ? options.agent : { id: 'agent-1', name: 'Nova' },
      ),
    findConversationByContact: jest.fn().mockResolvedValue(conversation),
    recentMessages: jest
      .fn()
      .mockResolvedValue([
        { id: 'm1', role: 'user', content: 'Hola', created_at: new Date() },
      ]),
    addMessage: jest.fn().mockResolvedValue(true),
    markNeedsHuman: jest.fn().mockResolvedValue({}),
  };
  const engine = {
    handleIncoming: options.engineFails
      ? jest.fn().mockRejectedValue(new Error('quota'))
      : jest.fn().mockResolvedValue({ reply: 'Hola!' }),
  };
  const rateLimit = { consume: jest.fn().mockResolvedValue(undefined) };
  const service = new AgentWebChatService(
    repository as unknown as AgentsRepository,
    engine as unknown as AgentEngineService,
    rateLimit as unknown as RateLimitService,
  );
  return { service, repository, engine, rateLimit };
}

describe('AgentWebChatService', () => {
  it('reports the chat off when the store has no active STORE agent', async () => {
    const { service } = setup({ agent: null });
    await expect(service.status('nova-icenter')).resolves.toEqual({
      enabled: false,
      agentName: null,
    });
    await expect(
      service.send('nova-icenter', SESSION, 'Hola', '1.1.1.1'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('routes the visitor message to the agent on the WEB channel', async () => {
    const { service, engine, rateLimit } = setup();
    const result = await service.send(
      'nova-icenter',
      SESSION,
      'Hola',
      '1.1.1.1',
    );
    expect(rateLimit.consume).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'nova-icenter:1.1.1.1' }),
    );
    expect(engine.handleIncoming).toHaveBeenCalledWith({
      agentId: 'agent-1',
      channel: 'WEB',
      contactKey: `web:${SESSION}`,
      text: 'Hola',
    });
    expect(result.messages).toHaveLength(1);
  });

  it('hands over to a person when the agent cannot answer', async () => {
    const { service, repository } = setup({ engineFails: true });
    await service.send('nova-icenter', SESSION, 'Hola', '1.1.1.1');
    expect(repository.addMessage).toHaveBeenCalledWith(
      'conv-1',
      'assistant',
      expect.stringContaining('vendedor'),
    );
    expect(repository.markNeedsHuman).toHaveBeenCalledWith('conv-1');
  });
});
