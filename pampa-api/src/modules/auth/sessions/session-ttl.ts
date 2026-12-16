/**
 * Access tokens last a work shift. This is not a revocation window: every
 * request resolves the session row (revoked_at, token_version, active user and
 * company), so logout, password or role changes still take effect at once.
 */
export const ACCESS_TTL_SECONDS = 12 * 60 * 60;

/** Sliding: each refresh starts a new 90-day window. */
export const REFRESH_TTL_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * Two tabs may refresh with the same token at the same moment. Within this
 * window the loser gets its own session instead of revoking the whole family.
 */
export const REFRESH_REUSE_GRACE_MS = 60 * 1000;
