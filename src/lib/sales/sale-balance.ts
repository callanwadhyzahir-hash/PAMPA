import type { Sale } from '@/services/commercial/sales.service';

export const completedPayments = (sale: Sale) =>
  sale.payment.filter((payment) => payment.status === 'COMPLETED');

/** What is still owed on the sale. */
export const saleBalance = (sale: Sale) =>
  Number(
    (
      Number(sale.total) -
      completedPayments(sale).reduce((sum, row) => sum + Number(row.total), 0)
    ).toFixed(2),
  );

/** Wholesale orders can change until they are fully paid. */
export const isEditableWholesale = (sale: Sale) =>
  Boolean(sale.is_wholesale) &&
  ['CONFIRMED', 'PARTIALLY_PAID'].includes(sale.status);
