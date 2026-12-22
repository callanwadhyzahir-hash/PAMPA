export interface DraftItem {
  productId: string;
  variantId?: string;
  quantity: string;
  discountPercent: string;
  /** Unit price typed by hand; when set, the discount is derived from it. */
  unitPrice?: string;
}

const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/** Unit price the line is charged at, before tax. */
export function draftUnitPrice(item: DraftItem, listPrice: number): number {
  if (item.unitPrice !== undefined) return Number(item.unitPrice) || 0;
  const discount = Math.min(Math.max(Number(item.discountPercent) || 0, 0), 100);
  return round(listPrice * (1 - discount / 100));
}

/** Difference with the list price in %: positive is a discount. */
export function priceDifferencePercent(price: number, listPrice: number): number {
  return listPrice > 0 ? round(((listPrice - price) / listPrice) * 100) : 0;
}

/** Sets the price by hand and shows the discount it means. */
export function withUnitPrice(
  item: DraftItem,
  unitPrice: string,
  listPrice: number,
): DraftItem {
  const difference = priceDifferencePercent(Number(unitPrice) || 0, listPrice);
  return {
    ...item,
    unitPrice,
    discountPercent: unitPrice === '' ? '0' : String(Math.max(0, difference)),
  };
}

/** Sets the discount, dropping any price typed by hand. */
export function withDiscount(item: DraftItem, discountPercent: string): DraftItem {
  return { ...item, unitPrice: undefined, discountPercent };
}

/** Net, tax, card surcharge and total, rounded line by line like the API. */
export function draftTotals(
  lines: Array<{ item: DraftItem; listPrice: number; taxRate: number }>,
  surchargePercent = 0,
) {
  let net = 0;
  let tax = 0;
  for (const { item, listPrice, taxRate } of lines) {
    const quantity = Number(item.quantity) || 0;
    const discount = Math.min(Math.max(Number(item.discountPercent) || 0, 0), 100);
    const gross = round(listPrice * quantity);
    const lineNet =
      item.unitPrice !== undefined
        ? round(draftUnitPrice(item, listPrice) * quantity)
        : round(gross - round((gross * discount) / 100));
    net += lineNet;
    tax += round((lineNet * taxRate) / 100);
  }
  const surcharge = round((round(net + tax) * surchargePercent) / 100);
  return {
    net: round(net),
    tax: round(tax),
    surcharge,
    total: round(net + tax + surcharge),
  };
}

/**
 * Adds a scanned/selected product to the draft cart: increments quantity by
 * one if it's already there, otherwise appends it with quantity 1. Used by
 * both manual selection and barcode scan-to-add so re-scanning the same
 * product behaves like clicking it again. Matches on (productId, variantId)
 * so two variants of the same product are separate lines.
 */
export function addProductToDraft(
  items: DraftItem[],
  productId: string,
  variantId?: string,
): DraftItem[] {
  const existing = items.find(
    (item) => item.productId === productId && item.variantId === variantId,
  );
  if (existing) {
    return items.map((item) =>
      item.productId === productId && item.variantId === variantId
        ? { ...item, quantity: String(Number(item.quantity) + 1) }
        : item,
    );
  }
  return [
    ...items,
    {
      productId,
      ...(variantId ? { variantId } : {}),
      quantity: '1',
      discountPercent: '0',
    },
  ];
}
