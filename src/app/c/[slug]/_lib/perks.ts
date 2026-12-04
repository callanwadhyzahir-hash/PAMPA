import { BadgePercent, CreditCard, Store, Truck, type LucideIcon } from 'lucide-react';

import { formatMoney } from '@/lib/format';
import type { StorefrontCheckoutConfig } from '@/services/storefront/storefront.service';

export interface Perk {
  icon: LucideIcon;
  title: string;
  detail: string;
}

/** Buyer-facing selling points derived from the store's real checkout config — never invented. */
export function buildPerks(checkout: StorefrontCheckoutConfig | null | undefined): Perk[] {
  if (!checkout) return [];
  const perks: Perk[] = [];

  const mp = checkout.paymentMethods.find((m) => m.method === 'MERCADOPAGO');
  if (mp) {
    perks.push({
      icon: CreditCard,
      title:
        mp.maxInstallments && mp.maxInstallments > 1
          ? `Hasta ${mp.maxInstallments} cuotas`
          : 'Pagá online',
      detail: 'Tarjetas, débito o dinero en cuenta con Mercado Pago',
    });
  }

  const discount = Math.max(0, ...checkout.paymentMethods.map((m) => m.discountPercent));
  if (discount > 0) {
    perks.push({
      icon: BadgePercent,
      title: `${discount}% de descuento`,
      detail: 'Pagando por transferencia o en efectivo',
    });
  }

  const { delivery } = checkout;
  if (delivery.freeShippingFrom) {
    perks.push({
      icon: Truck,
      title: `Envío gratis desde ${formatMoney(delivery.freeShippingFrom)}`,
      detail: delivery.nationwide ? 'Enviamos a todo el país' : 'Envío a domicilio en la zona',
    });
  } else if (delivery.nationwide || delivery.localDelivery) {
    perks.push({
      icon: Truck,
      title: delivery.nationwide ? 'Envíos a todo el país' : 'Envío a domicilio',
      detail: delivery.localDelivery?.area ?? 'Seguimiento de tu pedido online',
    });
  }

  if (delivery.pickup) {
    perks.push({
      icon: Store,
      title: 'Retiro sin cargo',
      detail: delivery.pickup.address ?? 'Coordinamos el retiro en el local',
    });
  }

  return perks;
}
