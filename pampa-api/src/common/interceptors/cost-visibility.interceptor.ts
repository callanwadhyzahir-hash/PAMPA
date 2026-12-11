import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { COSTS_PERMISSION } from '../../modules/auth/rbac/rbac.definitions';
import type { SecurityContext } from '../../modules/auth/types/security-context';

/**
 * Response keys that reveal what the business pays, earns or bills in total. Stripped from
 * every response for callers without `costs.read`, so new endpoints are
 * covered without each service remembering to hide them.
 */
export const COST_FIELDS: ReadonlySet<string> = new Set([
  'cost',
  'cost_usd',
  'costUsd',
  'unit_cost',
  'unitCost',
  'parts_cost',
  'partsCost',
  'profit',
  'profitUsd',
  'profit30d',
  'stockCostUsd',
  // Aggregated revenue (facturación) is owner-only too.
  'revenueUsd',
  'revenue30d',
  // Merchandise intake: totals and the delivery-note photo show costs.
  'total_cost',
  'totalCost',
  'attachment_url',
  'attachmentUrl',
]);

export function canSeeCosts(user: SecurityContext | undefined): boolean {
  return Boolean(user?.permissions?.includes(COSTS_PERMISSION));
}

/** Deep copy of `value` without cost keys; class instances (Decimal, Date, Buffer) pass through. */
export function stripCostFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripCostFields);
  if (value && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value) as object | null;
    if (proto !== Object.prototype && proto !== null) return value;
    const result: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) {
      if (!COST_FIELDS.has(key)) result[key] = stripCostFields(nested);
    }
    return result;
  }
  return value;
}

@Injectable()
export class CostVisibilityInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const user = context
      .switchToHttp()
      .getRequest<{ user?: SecurityContext }>().user;
    // Platform admins see their own console data; everyone else (including
    // anonymous storefront calls) gets costs only with the permission.
    if (user?.isPlatformAdmin || canSeeCosts(user)) return next.handle();
    return next.handle().pipe(map(stripCostFields));
  }
}
