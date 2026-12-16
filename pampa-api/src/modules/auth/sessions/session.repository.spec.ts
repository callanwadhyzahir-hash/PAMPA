import type { PrismaService } from '../../../database/prisma.service';
import { SessionRepository } from './session.repository';

const DAY_MS = 24 * 60 * 60 * 1000;

function setup(revokedSecondsAgo: number | null, liveSiblings: number) {
  const session = {
    findUnique: jest.fn().mockResolvedValue({
      id: 'old-session',
      family_id: 'family',
      user_id: 'user',
      expires_at: new Date(Date.now() + DAY_MS),
      revoked_at:
        revokedSecondsAgo === null
          ? null
          : new Date(Date.now() - revokedSecondsAgo * 1000),
      user: {
        id: 'user',
        company_id: 'company',
        token_version: 1,
        is_active: true,
        company: { is_active: true },
      },
    }),
    count: jest.fn().mockResolvedValue(liveSiblings),
    update: jest.fn(),
    updateMany: jest.fn(),
    create: jest.fn().mockResolvedValue({ id: 'next-session' }),
  };
  const prisma = {
    $transaction: (run: (tx: unknown) => unknown) => run({ session }),
  };
  const repository = new SessionRepository(prisma as unknown as PrismaService);
  const rotate = () =>
    repository.rotate({
      currentHash: 'current',
      nextHash: 'next',
      nextExpiresAt: new Date(Date.now() + DAY_MS),
    });
  return { session, rotate };
}

describe('SessionRepository.rotate', () => {
  it('rotates a live token and revokes it', async () => {
    const { session, rotate } = setup(null, 0);
    await expect(rotate()).resolves.toMatchObject({ status: 'ROTATED' });
    expect(session.update).toHaveBeenCalledTimes(1);
  });

  it('keeps both tabs signed in when they refresh at the same time', async () => {
    const { session, rotate } = setup(5, 1);
    await expect(rotate()).resolves.toMatchObject({
      status: 'ROTATED',
      sessionId: 'next-session',
    });
    expect(session.updateMany).not.toHaveBeenCalled();
  });

  it('does not revive a session that was just logged out', async () => {
    const { session, rotate } = setup(5, 0);
    await expect(rotate()).resolves.toEqual({ status: 'REUSED_OR_INACTIVE' });
    expect(session.create).not.toHaveBeenCalled();
  });

  it('revokes the family when an old token is replayed', async () => {
    const { session, rotate } = setup(120, 1);
    await expect(rotate()).resolves.toEqual({ status: 'REUSED_OR_INACTIVE' });
    expect(session.updateMany).toHaveBeenCalledTimes(1);
  });
});
