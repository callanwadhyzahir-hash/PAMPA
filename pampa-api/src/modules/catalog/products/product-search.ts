import {
  UNKNOWN_DEVICE,
  compareModels,
  normalizeText,
  parseDeviceModels,
  type DeviceModel,
} from './device-models';

/** What the search needs to know about each product. */
export interface ProductSearchRow {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
  category: string | null;
  barcodes: string[];
  variants: string[];
  units: number;
}

export interface ProductSearch {
  search?: string;
  caseBrand?: string;
  caseModel?: string;
}

const STOP_WORDS = new Set(['de', 'del', 'para', 'con', 'el', 'la', 'y', 'en']);

const compact = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]/g, '');

const words = (value: string) =>
  normalizeText(value)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** "fundas" finds "Funda" and "negro" finds "Negra". */
function stem(word: string): string {
  if (/\d/.test(word) || word.length < 4) return word;
  const singular = word.replace(/s$/, '');
  return singular.length >= 5 ? singular.replace(/[ao]$/, '') : singular;
}

function matchesToken(haystack: string, token: string): boolean {
  // "15" must not match "215", and "fe" must not match "cafe".
  if (/^\d/.test(token)) {
    return new RegExp(`(^|[^0-9])${token}`).test(haystack);
  }
  return token.length < 3
    ? ` ${haystack}`.includes(` ${token}`)
    : haystack.includes(token);
}

export function isPhoneCase(row: Pick<ProductSearchRow, 'name' | 'category'>) {
  return (
    /funda/i.test(row.category ?? '') ||
    /^\s*(fundas?|carcasas?)\b/i.test(row.name)
  );
}

function caseModels(row: ProductSearchRow): DeviceModel[] {
  const models = parseDeviceModels(row.name);
  return models.length > 0 ? models : [UNKNOWN_DEVICE];
}

/** Model the user is looking for, also when typed without the brand. */
function searchedModels(search: string): string[] {
  const text = normalizeText(search);
  const direct = parseDeviceModels(text);
  if (direct.length > 0) return direct.map((item) => item.model);
  const guess = text
    .replace(/(^|\s)(\d{1,2}|x[rs]?)(?=\s|$)/, '$1iphone $2')
    .replace(/(^|\s)([sa]\d{2})(?=\s|$)/, '$1samsung $2');
  return parseDeviceModels(guess).map((item) => item.model);
}

/** Products matching every word typed, best matches first. */
export function searchProducts(
  rows: ProductSearchRow[],
  { search, caseBrand, caseModel }: ProductSearch,
): ProductSearchRow[] {
  const typed = search ? words(search) : [];
  const meaningful = typed.filter((word) => !STOP_WORDS.has(word));
  const tokens = (meaningful.length > 0 ? meaningful : typed).map(stem);
  const code = compact(search ?? '');
  const models = search ? searchedModels(search) : [];

  const matches: Array<{ row: ProductSearchRow; rank: number; model: string }> =
    [];
  for (const row of rows) {
    if (caseBrand || caseModel) {
      if (!isPhoneCase(row)) continue;
      const fits = caseModels(row).some(
        (item) =>
          (!caseBrand || item.brand === caseBrand) &&
          (!caseModel || item.model === caseModel),
      );
      if (!fits) continue;
    }
    const rank = search ? rankRow(row, tokens, code, models) : 0;
    if (rank === null) continue;
    matches.push({
      row,
      rank,
      model: caseBrand ? caseModels(row)[0].model : '',
    });
  }
  return matches
    .sort(
      (a, b) =>
        Number(b.row.isActive) - Number(a.row.isActive) ||
        a.rank - b.rank ||
        compareModels(a.model, b.model) ||
        a.row.name.localeCompare(b.row.name, 'es', { numeric: true }),
    )
    .map((match) => match.row);
}

/** Lower is better; null when the product does not match. */
function rankRow(
  row: ProductSearchRow,
  tokens: string[],
  code: string,
  models: string[],
): number | null {
  const codes = [row.code, ...row.barcodes].map(compact);
  if (code && codes.includes(code)) return 0;
  const name = words(row.name).join(' ');
  const everything = [
    name,
    ...[row.code, row.category ?? '', ...row.variants].map((value) =>
      words(value).join(' '),
    ),
  ].join(' ');
  if (
    tokens.length > 0 &&
    tokens.every((token) => matchesToken(everything, token))
  ) {
    const exactModel =
      models.length > 0 &&
      parseDeviceModels(row.name).some((item) => models.includes(item.model));
    if (exactModel) return 1;
    return tokens.every((token) => matchesToken(name, token)) ? 2 : 3;
  }
  // Part of a code; short numbers would match almost any barcode.
  return code.length >= 4 && codes.some((value) => value.includes(code))
    ? 4
    : null;
}

export interface CaseBrand {
  brand: string;
  products: number;
  units: number;
  models: Array<{ model: string; products: number; units: number }>;
}

/** Phone cases grouped by brand and model, for the pickers. */
export function groupCases(rows: ProductSearchRow[]): CaseBrand[] {
  const brands = new Map<string, CaseBrand>();
  for (const row of rows) {
    if (!isPhoneCase(row)) continue;
    const counted = new Set<string>();
    for (const { brand, model } of caseModels(row)) {
      const group = brands.get(brand) ?? {
        brand,
        products: 0,
        units: 0,
        models: [],
      };
      brands.set(brand, group);
      if (!counted.has(brand)) {
        counted.add(brand);
        group.products += 1;
        group.units += row.units;
      }
      let entry = group.models.find((item) => item.model === model);
      if (!entry) {
        entry = { model, products: 0, units: 0 };
        group.models.push(entry);
      }
      entry.products += 1;
      entry.units += row.units;
    }
  }
  const last = (brand: string) => Number(brand === UNKNOWN_DEVICE.brand);
  return [...brands.values()]
    .map((group) => ({
      ...group,
      models: group.models.sort((a, b) => compareModels(a.model, b.model)),
    }))
    .sort((a, b) => last(a.brand) - last(b.brand) || b.products - a.products);
}
