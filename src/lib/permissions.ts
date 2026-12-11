import type { AuthUser } from '@/types/auth';

/** Costs, margins and profits: owner-only by default (the API strips them otherwise). */
export const COSTS_PERMISSION = 'costs.read';

export function canSeeCosts(user: AuthUser | null | undefined): boolean {
  return user?.permissions.includes(COSTS_PERMISSION) ?? false;
}

export function hasPermission(user: AuthUser | null | undefined, code: string): boolean {
  return user?.permissions.includes(code) ?? false;
}

/** The shop runs a repair workshop (same rule the sidebar uses). */
export function offersRepairs(user: AuthUser | null | undefined): boolean {
  return user?.company.businessProfile?.activity === 'SALES_AND_REPAIR';
}
