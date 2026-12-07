'use client';

import { CreditCard, Store, Truck } from 'lucide-react';

import { formatMoney } from '@/lib/format';

import { useCatalog } from './catalog-context';

/** Payment and delivery highlights shown on product and device pages. */
export function PurchaseInfo() {
  const { catalog } = useCatalog();
  const checkout = catalog?.checkout;
  if (!checkout) return null;
  const mp = checkout.paymentMethods.find((m) => m.method === 'MERCADOPAGO');
  const discount = Math.max(0, ...checkout.paymentMethods.map((m) => m.discountPercent));
  const rows = [
    mp
      ? {
          icon: CreditCard,
          text: `Tarjetas, débito, dinero en cuenta o efectivo con Mercado Pago${
            mp.maxInstallments && mp.maxInstallments > 1 ? ` · hasta ${mp.maxInstallments} cuotas` : ''
          }`,
        }
      : null,
    discount > 0 ? { icon: CreditCard, text: `${discount}% off pagando por transferencia o efectivo` } : null,
    checkout.delivery.nationwide || checkout.delivery.localDelivery
      ? {
          icon: Truck,
          text: `${checkout.delivery.nationwide ? 'Envíos a todo el país' : 'Envío a domicilio en la zona'}${
            checkout.delivery.freeShippingFrom
              ? ` · gratis desde ${formatMoney(checkout.delivery.freeShippingFrom)}`
              : ''
          }`,
        }
      : null,
    checkout.delivery.pickup
      ? {
          icon: Store,
          text: `Retiro sin cargo${checkout.delivery.pickup.address ? ` en ${checkout.delivery.pickup.address}` : ''}`,
        }
      : null,
  ].filter((row): row is { icon: typeof Truck; text: string } => row !== null);
  if (rows.length === 0) return null;
  return (
    <ul className="divide-y divide-border rounded-2xl border border-border bg-card text-sm">
      {rows.map((row) => (
        <li key={row.text} className="flex items-start gap-3 px-4 py-3.5">
          <row.icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span className="text-muted-foreground">{row.text}</span>
        </li>
      ))}
    </ul>
  );
}
