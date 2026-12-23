export interface DeviceModel {
  brand: string;
  model: string;
}

/** Cases whose name does not say which phone they fit. */
export const UNKNOWN_DEVICE: DeviceModel = {
  brand: 'Otras',
  model: 'Sin modelo en el nombre',
};

const IPHONE_MODEL =
  /^\s*(\d{1,2}e?|x[rs]?|se|air)(?![a-z0-9])(?:\s*(pro max|pro|plus|mini|max|air)(?![a-z]))?/;
const SAMSUNG_MODEL =
  /^\s*((?:z\s*)?(?:flip|fold)\s*\d{0,2}|note\s*\d{1,2}|[samj]\s*\d{1,3})(?![0-9])(?:\s*(ultra|plus|fe|lite)(?![a-z]))?/;
/** "Moto G54 - Soul": everything up to the dash is the model. */
const OTHER_BRANDS: Array<[RegExp, string]> = [
  [/\b(?:motorola|moto)\b/, 'Motorola'],
  [/\b(?:xiaomi|redmi|poco)\b/, 'Xiaomi'],
  [/\bhuawei\b/, 'Huawei'],
  [/\btcl\b/, 'TCL'],
];

/** Lowercase, no accents, and the usual ways of writing a model unified. */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\bpromax\b/g, 'pro max')
    .replace(/\b(iphone|iph|ip)(?=\d)/g, 'iphone ')
    .replace(/(\d)\s*\+/g, '$1 plus')
    .replace(/(\d)\s*pm\b/g, '$1 pro max')
    .replace(/(\d)(?=(?:pro|plus|ultra|max|mini|fe)(?:max)?\b)/g, '$1 ')
    .replace(/\bpromax\b/g, 'pro max')
    .replace(/\s+/g, ' ')
    .trim();
}

function capitalize(text: string): string {
  return text.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

function iphoneName(base: string, tier?: string): string {
  const name = /^\d/.test(base)
    ? base
    : base === 'air'
      ? 'Air'
      : base.toUpperCase();
  return ['iPhone', name, tier ? capitalize(tier) : '']
    .filter(Boolean)
    .join(' ');
}

function samsungName(base: string, tier?: string): string {
  const name = capitalize(base.replace(/^([samj])\s+/, '$1'));
  const suffix = tier === 'fe' ? 'FE' : tier ? capitalize(tier) : '';
  return ['Samsung', name, suffix].filter(Boolean).join(' ');
}

/** Reads "13 / 13 Pro" style lists: one entry per model. */
function readModels(
  rest: string,
  pattern: RegExp,
  toName: (base: string, tier?: string) => string,
): string[] {
  const models: string[] = [];
  let pending = rest;
  for (;;) {
    const match = pattern.exec(pending);
    if (!match) return models;
    const name = toName(match[1].trim(), match[2]);
    if (!models.includes(name)) models.push(name);
    const separator =
      /^\s*(?:\/|,|\by\b)\s*(?:(?:iphone|samsung|galaxy)\s*)*/.exec(
        pending.slice(match[0].length),
      );
    if (!separator) return models;
    pending = pending.slice(match[0].length + separator[0].length);
  }
}

/** Phones named in a product name; a case may fit more than one. */
export function parseDeviceModels(name: string): DeviceModel[] {
  const text = normalizeText(name);
  const iphone = /\biphone\b/.exec(text);
  if (iphone) {
    return readModels(
      text.slice(iphone.index + iphone[0].length),
      IPHONE_MODEL,
      iphoneName,
    ).map((model) => ({ brand: 'iPhone', model }));
  }
  const samsung = /\b(?:samsung(?: galaxy)?|galaxy)\b/.exec(text);
  if (samsung) {
    return readModels(
      text.slice(samsung.index + samsung[0].length),
      SAMSUNG_MODEL,
      samsungName,
    ).map((model) => ({ brand: 'Samsung', model }));
  }
  for (const [pattern, brand] of OTHER_BRANDS) {
    const match = pattern.exec(text);
    if (!match) continue;
    const model = text
      .slice(match.index)
      .split(/\s+-|[-(,]\s/)[0]
      .trim();
    return model === match[0] ? [] : [{ brand, model: capitalize(model) }];
  }
  return [];
}

const TIERS = [
  'mini',
  'fe',
  'lite',
  'air',
  'plus',
  'pro',
  'max',
  'pro max',
  'ultra',
];

/** Newest generation first; base, Plus, Pro, Pro Max inside each one. */
export function compareModels(a: string, b: string): number {
  const [left, right] = [modelOrder(a), modelOrder(b)];
  return (
    left.family.localeCompare(right.family) ||
    right.generation - left.generation ||
    left.tier - right.tier ||
    a.localeCompare(b, 'es', { numeric: true })
  );
}

function modelOrder(model: string) {
  const text = normalizeText(model);
  const number = /\d+/.exec(text);
  const tier = / (pro max|mini|fe|lite|air|plus|pro|max|ultra)$/.exec(text);
  return {
    // Keeps the Galaxy S, A, Z and Note lines apart.
    family: /^samsung ([a-z]+)/.exec(text)?.[1] ?? '',
    generation: number ? Number(number[0]) : / x[rs]?\b/.test(text) ? 10 : 0,
    tier: tier ? TIERS.indexOf(tier[1]) : -1,
  };
}
