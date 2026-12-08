import type { ConfigService } from '@nestjs/config';

import { AgentSecretCipher } from './agent-secret-cipher';

const cipherWith = (key?: string) =>
  new AgentSecretCipher({ get: () => key } as unknown as ConfigService);

describe('AgentSecretCipher', () => {
  it('round-trips and never stores the plaintext', () => {
    const cipher = cipherWith('k'.repeat(40));
    const encrypted = cipher.encrypt('EAAG-secret-token');
    expect(encrypted).not.toContain('EAAG');
    expect(cipher.decrypt(encrypted)).toBe('EAAG-secret-token');
  });

  it('refuses to work without a strong key', () => {
    expect(() => cipherWith('short').encrypt('x')).toThrow(
      'AGENTS_ENCRYPTION_KEY',
    );
  });
});
