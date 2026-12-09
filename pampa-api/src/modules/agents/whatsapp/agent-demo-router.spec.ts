import type { AgentsRepository } from '../agents.repository';
import { AgentDemoRouter, DEMO_STORE_NOTE } from './agent-demo-router';

const host = { id: 'pampa', demo_company_id: 'nova-co' };
const demo = {
  id: 'nova',
  name: 'Nova',
  names: ['Nova iCenter', 'Nova iCenter', 'nova icenter'],
};

function setup(
  conversations: Record<string, { last_message_at: Date } | null> = {},
  demoAgent: unknown = demo,
) {
  const repository = {
    findDemoAgent: jest.fn().mockResolvedValue(demoAgent),
    findContactConversation: jest.fn((agentId: string) =>
      Promise.resolve(conversations[agentId] ?? null),
    ),
  };
  return new AgentDemoRouter(repository as unknown as AgentsRepository);
}

describe('AgentDemoRouter', () => {
  it('keeps the number agent when there is no demo store', async () => {
    const router = setup({}, null);
    await expect(router.route(host, '549', 'Hola')).resolves.toEqual({
      agentId: 'pampa',
      demo: false,
    });
  });

  it('enters the demo when the message names the store (bubble text)', async () => {
    const router = setup();
    const route = await router.route(
      host,
      '549',
      'Hola Nova iCenter, quiero consultar por esto: https://pampa-erp.com/c/nova-icenter/equipo/1',
    );
    expect(route).toEqual({
      agentId: 'nova',
      demo: true,
      note: DEMO_STORE_NOTE,
      storeName: 'Nova iCenter',
    });
  });

  it('stays in the demo until SALIR, then goes back', async () => {
    const router = setup({
      nova: { last_message_at: new Date('2026-12-08T10:05:00Z') },
      pampa: { last_message_at: new Date('2026-12-08T10:00:00Z') },
    });
    await expect(
      router.route(host, '549', 'tienen iphone 15?'),
    ).resolves.toMatchObject({
      agentId: 'nova',
    });
    await expect(router.route(host, '549', 'Salir')).resolves.toMatchObject({
      agentId: 'pampa',
      demo: false,
    });
  });

  it('offers the demo to people talking to the number agent', async () => {
    const router = setup({
      pampa: { last_message_at: new Date() },
    });
    const route = await router.route(host, '549', 'cuánto sale PAMPA?');
    expect(route.agentId).toBe('pampa');
    expect(route.note).toContain('Hola Nova iCenter');
  });
});
