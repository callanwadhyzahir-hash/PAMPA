import { NotFoundException } from '@nestjs/common';

import type {
  AgentChatInput,
  AiGatewayService,
} from '../ai/gateway/ai-gateway.service';
import type { AgentCatalogService } from './agent-catalog.service';
import type { AgentOrderService } from './agent-order.service';
import { AgentEngineService } from './agent-engine.service';
import type { AgentsRepository } from './agents.repository';

const agent = {
  id: 'agent-1',
  owner_company_id: 'company-pampa',
  name: 'Asistente PAMPA',
  is_active: true,
  tone: 'Cercano',
  knowledge: 'PAMPA cuesta $55.000 por mes.',
};

function setup(
  overrides: Partial<Record<keyof AgentsRepository, unknown>> = {},
) {
  const repository = {
    findAgent: jest.fn().mockResolvedValue(agent),
    upsertConversation: jest.fn().mockResolvedValue({ id: 'conv-1' }),
    recentMessages: jest.fn().mockResolvedValue([
      { role: 'user', content: 'Hola', created_at: new Date() },
      {
        role: 'assistant',
        content: '¡Hola! ¿En qué te ayudo?',
        created_at: new Date(),
      },
    ]),
    addMessage: jest.fn().mockResolvedValue(true),
    findConversation: jest.fn().mockResolvedValue({ needs_human: false }),
    upsertLead: jest.fn().mockResolvedValue({}),
    markNeedsHuman: jest.fn().mockResolvedValue({}),
    setNeedsHuman: jest.fn().mockResolvedValue({}),
    ...overrides,
  };
  const catalog = {
    search: jest.fn().mockResolvedValue({ items: [] }),
  };
  let captured: AgentChatInput | undefined;
  const gateway = {
    agentChat: jest.fn((input: AgentChatInput) => {
      captured = input;
      return Promise.resolve({
        reply: 'Cuesta $55.000 por mes.',
        toolCallsExecuted: 0,
        creditsUsed: 1.5,
      });
    }),
  };
  const engine = new AgentEngineService(
    repository as unknown as AgentsRepository,
    gateway as unknown as AiGatewayService,
    catalog as unknown as AgentCatalogService,
    { create: jest.fn() } as unknown as AgentOrderService,
  );
  return { engine, repository, gateway, catalog, input: () => captured! };
}

describe('AgentEngineService', () => {
  it('runs a turn with the stored history and persists the exchange', async () => {
    const { engine, repository, input } = setup();

    const result = await engine.handleIncoming({
      agentId: 'agent-1',
      channel: 'SIMULATOR',
      contactKey: 'sim-1',
      text: '  ¿Cuánto sale?  ',
    });

    expect(result).toEqual({
      conversationId: 'conv-1',
      reply: 'Cuesta $55.000 por mes.',
      needsHuman: false,
      escalated: false,
      creditsUsed: 1.5,
    });
    const sent = input();
    expect(sent.ownerCompanyId).toBe('company-pampa');
    expect(sent.message).toBe('¿Cuánto sale?');
    expect(sent.history).toHaveLength(2);
    expect(sent.systemPrompt).toContain('PAMPA cuesta $55.000 por mes.');
    expect(sent.tools.map((tool) => tool.name)).toEqual([
      'capture_lead',
      'request_human',
    ]);
    expect(repository.addMessage).toHaveBeenNthCalledWith(
      1,
      'conv-1',
      'user',
      '¿Cuánto sale?',
      undefined,
    );
    expect(repository.addMessage).toHaveBeenNthCalledWith(
      2,
      'conv-1',
      'assistant',
      'Cuesta $55.000 por mes.',
    );
  });

  it('ignores a re-delivered channel message without calling the model', async () => {
    const { engine, gateway } = setup({
      addMessage: jest.fn().mockResolvedValue(false),
    });

    const result = await engine.handleIncoming({
      agentId: 'agent-1',
      channel: 'WHATSAPP',
      contactKey: '5491100000000',
      text: 'Hola',
      externalId: 'wamid.1',
    });

    expect(result.duplicate).toBe(true);
    expect(gateway.agentChat).not.toHaveBeenCalled();
  });

  it('rejects an inactive agent without calling the model', async () => {
    const { engine, gateway } = setup({
      findAgent: jest.fn().mockResolvedValue({ ...agent, is_active: false }),
    });

    await expect(
      engine.handleIncoming({
        agentId: 'agent-1',
        channel: 'SIMULATOR',
        contactKey: 'sim-1',
        text: 'Hola',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(gateway.agentChat).not.toHaveBeenCalled();
  });

  it('capture_lead stores only known, trimmed fields for this conversation', async () => {
    const { engine, repository, input } = setup();
    await engine.handleIncoming({
      agentId: 'agent-1',
      channel: 'SIMULATOR',
      contactKey: 'sim-1',
      text: 'Soy Ana',
    });

    const result = await input().executeTool('capture_lead', {
      name: '  Ana  ',
      city: '',
      vertical: 42,
    });

    expect(result).toEqual({ saved: ['name'] });
    expect(repository.upsertLead).toHaveBeenCalledWith('agent-1', 'conv-1', {
      name: 'Ana',
    });
  });

  it('capture_lead without fields saves nothing', async () => {
    const { engine, repository, input } = setup();
    await engine.handleIncoming({
      agentId: 'agent-1',
      channel: 'SIMULATOR',
      contactKey: 'sim-1',
      text: 'Hola',
    });

    await expect(input().executeTool('capture_lead', {})).resolves.toEqual({
      error: 'NO_FIELDS',
    });
    expect(repository.upsertLead).not.toHaveBeenCalled();
  });

  it('request_human flags the conversation', async () => {
    const { engine, repository, input } = setup();
    await engine.handleIncoming({
      agentId: 'agent-1',
      channel: 'SIMULATOR',
      contactKey: 'sim-1',
      text: 'Quiero hablar con alguien',
    });

    await input().executeTool('request_human', { reason: 'pide humano' });
    expect(repository.markNeedsHuman).toHaveBeenCalledWith('conv-1');
  });

  it('stores but does not answer while a person attends the conversation', async () => {
    const { engine, repository, gateway } = setup({
      upsertConversation: jest.fn().mockResolvedValue({
        id: 'conv-1',
        bot_paused: true,
        needs_human: false,
      }),
    });

    const result = await engine.handleIncoming({
      agentId: 'agent-1',
      channel: 'WHATSAPP',
      contactKey: '5491100000000',
      text: '¿Siguen ahí?',
      externalId: 'wamid.2',
    });

    expect(result.paused).toBe(true);
    expect(result.reply).toBe('');
    expect(gateway.agentChat).not.toHaveBeenCalled();
    expect(repository.addMessage).toHaveBeenCalledTimes(1);
    expect(repository.setNeedsHuman).toHaveBeenCalledWith('conv-1', true);
  });

  it('gives STORE agents the catalog search, scoped to the owner company', async () => {
    const { engine, catalog, input } = setup({
      findAgent: jest.fn().mockResolvedValue({ ...agent, kind: 'STORE' }),
    });
    await engine.handleIncoming({
      agentId: 'agent-1',
      channel: 'SIMULATOR',
      contactKey: 'sim-1',
      text: '¿Tenés iPhone 15?',
    });

    const sent = input();
    expect(sent.tools.map((tool) => tool.name)).toEqual([
      'capture_lead',
      'request_human',
      'search_catalog',
      'quote_trade_in',
      'create_order',
    ]);
    expect(sent.systemPrompt).toContain('search_catalog');
    await sent.executeTool('search_catalog', { query: 'iphone 15' });
    expect(catalog.search).toHaveBeenCalledWith('company-pampa', 'iphone 15');
  });

  it('feeds manual inbox replies to the model as assistant turns', async () => {
    const { engine, input } = setup({
      recentMessages: jest.fn().mockResolvedValue([
        { role: 'user', content: 'Hola', created_at: new Date() },
        { role: 'human', content: 'Te escribe Ana', created_at: new Date() },
      ]),
    });
    await engine.handleIncoming({
      agentId: 'agent-1',
      channel: 'SIMULATOR',
      contactKey: 'sim-1',
      text: 'Gracias',
    });
    expect(input().history.map((turn) => turn.role)).toEqual([
      'user',
      'assistant',
    ]);
  });
});
