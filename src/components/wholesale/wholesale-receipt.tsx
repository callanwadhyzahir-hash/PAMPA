import { snapshotText } from '@/lib/sales-presentation';
import { formatQuantity } from '@/lib/format';
import { saleBalance } from '@/lib/sales/sale-balance';
import type { Sale } from '@/services/commercial/sales.service';

/**
 * Printed document of a wholesale sale: shop logo, what the client pays for
 * each product and what they are meant to resell it at. Static colors only,
 * like the retail receipt.
 */
export function WholesaleReceipt({ sale }: { sale: Sale }) {
  const invoice = sale.invoice!;
  const company = invoice.company_snapshot;
  const client = invoice.client_snapshot;
  const shopName =
    sale.company?.name ?? snapshotText(company, 'name') ?? 'Empresa';
  const taxId = snapshotText(company, 'tax_id');
  const phone = snapshotText(company, 'phone');
  const email = snapshotText(company, 'email');
  const clientName =
    snapshotText(client, 'business_name') ||
    [snapshotText(client, 'first_name'), snapshotText(client, 'last_name')]
      .filter(Boolean)
      .join(' ') ||
    'Cliente';
  const clientTaxId = snapshotText(client, 'tax_id');
  const balance = saleBalance(sale);
  const paid = Number(sale.total) - balance;
  const hasTax = Number(sale.tax_total) > 0;

  return (
    <>
      <header className="flex items-start justify-between gap-6 border-b border-gray-300 pb-4">
        <div className="text-sm">
          {sale.company?.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={sale.company.logo_url}
              alt={shopName}
              className="mb-2 max-h-20 max-w-72 object-contain object-left"
            />
          ) : (
            <p className="text-xl font-bold">{shopName}</p>
          )}
          {taxId ? <p className="text-gray-600">CUIT: {taxId}</p> : null}
          {phone ? <p className="text-gray-600">{phone}</p> : null}
          {email ? <p className="text-gray-600">{email}</p> : null}
        </div>
        <div className="text-right text-sm">
          <h2 className="text-xl font-semibold">Venta mayorista</h2>
          <p className="font-medium">
            VTA-{String(sale.sale_number).padStart(8, '0')}
          </p>
          <p className="text-gray-600">
            {new Date(sale.sale_date).toLocaleDateString('es-AR')}
          </p>
          <p className="mt-1 text-[10px] text-gray-600">
            {invoice.document_label}
          </p>
          {sale.status === 'CANCELLED' ? (
            <p className="font-semibold text-red-600">ANULADA</p>
          ) : null}
        </div>
      </header>
      <p className="py-3 text-sm">
        <span className="text-gray-600">Cliente: </span>
        <span className="font-medium">{clientName}</span>
        {clientTaxId ? ` · CUIT/documento: ${clientTaxId}` : ''}
      </p>
      <table className="w-full border-t border-gray-300 text-sm">
        <thead>
          <tr className="border-b border-gray-300 text-left align-bottom text-gray-600">
            <th className="py-2 font-medium">Producto</th>
            <th className="px-2 py-2 text-right font-medium">Cant.</th>
            <th className="px-2 py-2 text-right font-medium">
              Precio mayorista
            </th>
            <th className="px-2 py-2 text-right font-medium">
              Precio de venta al público
            </th>
            <th className="py-2 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody>
          {sale.sale_item.map((item) => (
            <tr key={item.id} className="break-inside-avoid border-b border-gray-200">
              <td className="py-2">
                {item.product_name}
                {item.variant_label ? ` · ${item.variant_label}` : ''}
              </td>
              <td className="px-2 py-2 text-right">
                {formatQuantity(item.quantity, item.product.unit)}
              </td>
              <td className="px-2 py-2 text-right">
                {currency(Number(item.subtotal) / Number(item.quantity))}
              </td>
              <td className="px-2 py-2 text-right">
                {item.resale_price ? currency(item.resale_price) : '—'}
              </td>
              <td className="py-2 text-right">{currency(item.subtotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="ml-auto grid max-w-xs break-inside-avoid grid-cols-2 gap-x-6 gap-y-1 pt-4 text-sm">
        {hasTax ? (
          <>
            <dt className="text-gray-600">Subtotal</dt>
            <dd className="text-right">{currency(sale.subtotal)}</dd>
            <dt className="text-gray-600">IVA</dt>
            <dd className="text-right">{currency(sale.tax_total)}</dd>
          </>
        ) : null}
        <dt className="text-base font-semibold">Total</dt>
        <dd className="text-right text-base font-semibold">
          {currency(sale.total)}
        </dd>
        {sale.status !== 'CANCELLED' ? (
          <>
            <dt className="text-gray-600">Pagado</dt>
            <dd className="text-right">{currency(paid)}</dd>
            <dt className="font-semibold">Saldo pendiente</dt>
            <dd className="text-right font-semibold">{currency(balance)}</dd>
          </>
        ) : null}
      </dl>
      {sale.notes ? (
        <p className="mt-4 border-t border-gray-300 pt-3 text-sm">
          <span className="text-gray-600">Observaciones: </span>
          {sale.notes}
        </p>
      ) : null}
    </>
  );
}

function currency(value: string | number) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
  }).format(Number(value));
}
