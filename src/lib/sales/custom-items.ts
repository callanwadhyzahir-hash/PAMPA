import type { DraftItem } from './draft-items';

/** Something sold without being loaded in the catalog: no stock to discount. */
export interface CustomItem {
  key: number;
  name: string;
  quantity: string;
  unitPrice: string;
}

/** Hidden product every not-loaded line hangs from in the API. */
export const UNLISTED_CODE = 'PAMPA-SIN-CARGAR';

/** What is missing before the line can be charged, if anything. */
export function customItemProblem(item: CustomItem): string | null {
  const name = item.name.trim();
  if (!name) return 'Escribí el nombre del producto sin cargar.';
  if (!(Number(item.unitPrice) > 0)) return `Poné el precio de ${name}.`;
  if (!(Number(item.quantity) > 0)) return `Revisá la cantidad de ${name}.`;
  return null;
}

/** Adds the line, or sums the quantity when the same one is already there. */
export function addCustomItem(
  items: CustomItem[],
  next: CustomItem,
): CustomItem[] {
  const same = (item: CustomItem) =>
    next.name.trim() !== '' &&
    item.name.trim().toLowerCase() === next.name.trim().toLowerCase() &&
    Number(item.unitPrice) === Number(next.unitPrice);
  return items.some(same)
    ? items.map((item) =>
        same(item)
          ? {
              ...item,
              quantity: String(Number(item.quantity) + Number(next.quantity)),
            }
          : item,
      )
    : [...items, next];
}

/** The price typed by hand is final: no tax is added on top. */
export function customTotalLine(item: CustomItem): {
  item: DraftItem;
  listPrice: number;
  taxRate: number;
} {
  return {
    item: {
      productId: '',
      quantity: item.quantity,
      discountPercent: '0',
      unitPrice: item.unitPrice,
    },
    listPrice: Number(item.unitPrice) || 0,
    taxRate: 0,
  };
}
