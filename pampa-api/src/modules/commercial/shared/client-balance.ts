import type { TransactionClient } from '../../inventory/stock/repositories/stock.repository';

/** What the client owes: confirmed sales minus completed payments. */
export async function recalculateClientBalance(
  tx: TransactionClient,
  companyId: string,
  clientId?: string | null,
) {
  if (!clientId) return;
  await tx.$executeRaw`
    UPDATE "client" c
    SET "current_balance" = (
      SELECT COALESCE(SUM(s."total"), 0)
      FROM "sale" s
      WHERE s."company_id" = ${companyId}::uuid
        AND s."client_id" = ${clientId}::uuid
        AND s."status" IN ('CONFIRMED', 'PARTIALLY_PAID', 'PAID')
    ) - (
      SELECT COALESCE(SUM(p."total"), 0)
      FROM "payment" p
      JOIN "sale" s ON s."id" = p."sale_id"
      WHERE p."company_id" = ${companyId}::uuid
        AND s."client_id" = ${clientId}::uuid
        AND p."status" = 'COMPLETED'
    )
    WHERE c."id" = ${clientId}::uuid
      AND c."company_id" = ${companyId}::uuid
  `;
}
