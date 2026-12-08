/**
 * Published prices (ARS, final). Single source for the landing's plan section
 * and the Terms (/terminos), so both always show the same numbers. A price
 * change needs 30 days' notice to current clients (Terms, point 4).
 */
export const PRICING = {
  erpMonthly: 55_000,
  agentPlanMonthly: 175_000,
  agentSetup: 150_000,
  agentConversationsIncluded: 1_000,
} as const;

export function formatArs(amount: number) {
  return `$${amount.toLocaleString("es-AR")}`;
}
