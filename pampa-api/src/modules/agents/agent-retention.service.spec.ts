import type { AgentsRepository } from './agents.repository';
import { AgentRetentionService } from './agent-retention.service';

describe('AgentRetentionService', () => {
  it('purges with a 90-day cutoff', async () => {
    const repository = {
      purgeOlderThan: jest
        .fn()
        .mockResolvedValue({ messages: 3, conversations: 1 }),
    };
    const service = new AgentRetentionService(
      repository as unknown as AgentsRepository,
    );

    const result = await service.purge(new Date('2026-12-31T00:00:00Z'));

    expect(repository.purgeOlderThan).toHaveBeenCalledWith(
      new Date('2026-10-02T00:00:00Z'),
    );
    expect(result).toEqual({ messages: 3, conversations: 1 });
  });

  it('never throws when the purge fails', async () => {
    const repository = {
      purgeOlderThan: jest.fn().mockRejectedValue(new Error('db down')),
    };
    const service = new AgentRetentionService(
      repository as unknown as AgentsRepository,
    );
    await expect(service.purge()).resolves.toBeNull();
  });
});
