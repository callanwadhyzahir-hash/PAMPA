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

/**
 * Who a screen or tutorial is for. A user can belong to several:
 * - owner: sees the business dashboard (costs, profits, revenue).
 * - counter: front desk home ("Mostrador").
 * - bench: workshop queue ("Mi banco").
 * - repairs: the shop runs a repair workshop and the user can see its orders.
 */
export type Audience = 'owner' | 'counter' | 'bench' | 'repairs';

export function audiencesFor(user: AuthUser | null | undefined): Audience[] {
  if (!user) return [];
  const result: Audience[] = [];
  const repairs = offersRepairs(user) && hasPermission(user, 'apple.repairs.read');
  if (repairs) result.push('repairs');
  if (canSeeCosts(user)) {
    result.push('owner');
    return result;
  }
  if (hasPermission(user, 'sales.create') || hasPermission(user, 'stock.receive') || hasPermission(user, 'stock.adjust')) {
    result.push('counter');
  }
  // Front desk can open repair orders too, so the bench goes to whoever repairs:
  // the Técnico/Encargado roles, or a custom role that repairs but doesn't sell.
  if (
    repairs &&
    hasPermission(user, 'apple.repairs.manage') &&
    (user.roles.some((role) => role === 'TECHNICIAN' || role === 'SUPERVISOR') || !hasPermission(user, 'sales.create'))
  ) {
    result.push('bench');
  }
  return result;
}
