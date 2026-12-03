import {
  AR_PROVINCES,
  type DeliveryMethod,
  type ShippingSettings,
} from './checkout-settings';

export interface ShippingDestination {
  postalCode: string | null;
  province: string | null;
}

export interface CarrierQuote {
  carrier: string;
  carrierLabel: string;
  service: string;
  serviceLabel: string;
  price: number;
  eta: string | null;
}

export interface ShippingOption {
  /** Stable id the buyer sends back; the server recomputes the price from it. */
  id: string;
  method: DeliveryMethod;
  label: string;
  description: string | null;
  price: number;
  /** Price before the free-shipping rule, so the UI can show it crossed out. */
  originalPrice: number;
  eta: string | null;
  carrier: string | null;
  service: string | null;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Pure: every delivery option the catalog offers for a destination. Carrier
 * quotes (Envia) are fetched by the caller and passed in, so this stays
 * deterministic and unit-testable. Free shipping applies to every option
 * that actually ships (never changes pickup, which is already free).
 */
export function computeShippingOptions(
  settings: ShippingSettings,
  destination: ShippingDestination,
  productsSubtotal: number,
  carrierQuotes: CarrierQuote[] = [],
): ShippingOption[] {
  const options: ShippingOption[] = [];
  const free =
    settings.freeShippingFrom !== null &&
    productsSubtotal >= settings.freeShippingFrom;
  const finalPrice = (price: number) => (free ? 0 : round2(price));

  if (settings.pickup.enabled) {
    options.push({
      id: 'pickup',
      method: 'PICKUP',
      label: 'Retiro en el local',
      description: settings.pickup.address,
      price: 0,
      originalPrice: 0,
      eta: null,
      carrier: null,
      service: null,
    });
  }

  if (settings.local.enabled && destination.postalCode) {
    const covers =
      settings.local.postalCodes.length === 0 ||
      settings.local.postalCodes.includes(destination.postalCode);
    if (covers) {
      options.push({
        id: 'local',
        method: 'LOCAL_DELIVERY',
        label: 'Envío a domicilio (reparto propio)',
        description: settings.local.area,
        price: finalPrice(settings.local.price),
        originalPrice: round2(settings.local.price),
        eta: settings.local.eta,
        carrier: null,
        service: null,
      });
    }
  }

  const province =
    destination.province && destination.province in AR_PROVINCES
      ? destination.province
      : null;
  if (settings.national.enabled && province) {
    const price =
      settings.national.provincePrices[province] ??
      settings.national.defaultPrice;
    options.push({
      id: 'national',
      method: 'SHIPPING',
      label: `Envío a ${AR_PROVINCES[province]}`,
      description: null,
      price: finalPrice(price),
      originalPrice: round2(price),
      eta: settings.national.eta,
      carrier: null,
      service: null,
    });
  }

  for (const quote of carrierQuotes) {
    options.push({
      id: `envia:${quote.carrier}:${quote.service}`,
      method: 'SHIPPING',
      label: `${quote.carrierLabel} · ${quote.serviceLabel}`,
      description: null,
      price: finalPrice(quote.price),
      originalPrice: round2(quote.price),
      eta: quote.eta,
      carrier: quote.carrier,
      service: quote.service,
    });
  }

  // Pickup first, then cheapest.
  return options.sort((a, b) =>
    a.method === 'PICKUP' ? -1 : b.method === 'PICKUP' ? 1 : a.price - b.price,
  );
}

/** Discount for paying with transfer/cash, applied to the products subtotal only. */
export function paymentDiscount(subtotal: number, percent: number) {
  if (percent <= 0) return 0;
  return round2((subtotal * Math.min(percent, 50)) / 100);
}
