import type { PrismaService } from '../../../database/prisma.service';
import { AuthHousekeepingService } from './auth-housekeeping.service';

function prismaMock(count = 0) {
  const deleteMany = () => jest.fn().mockResolvedValue({ count });
  return {
    session: { deleteMany: deleteMany() },
    password_reset_token: { deleteMany: deleteMany() },
    email_verification_token: { deleteMany: deleteMany() },
    rate_limit_bucket: { deleteMany: deleteMany() },
  };
}

describe('AuthHousekeepingService', () => {
  const now = new Date('2026-12-31T00:00:00Z');

  it('deletes only rows past each grace window', async () => {
    const prisma = prismaMock(2);
    const service = new AuthHousekeepingService(
      prisma as unknown as PrismaService,
    );

    const result = await service.purge(now);

    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { expires_at: { lt: new Date('2026-12-01T00:00:00Z') } },
    });
    expect(prisma.password_reset_token.deleteMany).toHaveBeenCalledWith({
      where: { expires_at: { lt: new Date('2026-12-24T00:00:00Z') } },
    });
    expect(prisma.email_verification_token.deleteMany).toHaveBeenCalledWith({
      where: { expires_at: { lt: new Date('2026-12-24T00:00:00Z') } },
    });
    expect(prisma.rate_limit_bucket.deleteMany).toHaveBeenCalledWith({
      where: {
        updated_at: { lt: new Date('2026-12-30T00:00:00Z') },
        OR: [{ blocked_until: null }, { blocked_until: { lt: now } }],
      },
    });
    expect(result).toEqual({
      sessions: 2,
      passwordResets: 2,
      emailVerifications: 2,
      rateLimitBuckets: 2,
    });
  });

  it('never throws when the purge fails', async () => {
    const prisma = prismaMock();
    prisma.session.deleteMany.mockRejectedValue(new Error('db down'));
    const service = new AuthHousekeepingService(
      prisma as unknown as PrismaService,
    );
    await expect(service.purge(now)).resolves.toBeNull();
  });
});
