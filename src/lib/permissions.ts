import type { AuthUser } from '@/types/auth';

/** Costs, margins and profits: owner-only by default (the API strips them otherwise). */
export const COSTS_PERMISSION = 'costs.read';

export function canSeeCosts(user: AuthUser | null | undefined): boolean {
  return user?.permissions.includes(COSTS_PERMISSION) ?? false;
}
