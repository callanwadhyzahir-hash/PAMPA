import { FAMILY_MODELS } from './apple-catalog-families';

/**
 * Apple model catalog — iPhone 11 onwards + SE 2nd/3rd gen here, iPad / Mac /
 * Apple Watch / AirPods in apple-catalog-families.ts: official colors,
 * valid capacities and one official image per color, served from
 * /public/apple-models/<slug>/<color key>.webp.
 *
 * Devices still store `model` / `color` as free text (no FK), so images are
 * resolved by normalized name matching: older rows typed by hand still match.
 */

export interface AppleColor {
  /** File name under /apple-models/<model slug>/. */
  key: string;
  /** Spanish name stored in device.color. */
  name: string;
  hex: string;
  /** Extra spellings accepted when matching legacy free-text colors. */
  aliases?: string[];
  /** Image file when this color has none of its own (shares another color's). */
  file?: string;
}

export type AppleCategory = 'IPHONE' | 'IPAD' | 'MAC' | 'WATCH' | 'AIRPODS';

export const APPLE_CATEGORIES: Array<{ value: AppleCategory; label: string; optionLabel: string | null }> = [
  { value: 'IPHONE', label: 'iPhone', optionLabel: 'Capacidad' },
  { value: 'IPAD', label: 'iPad', optionLabel: 'Capacidad' },
  { value: 'MAC', label: 'Mac', optionLabel: 'Almacenamiento' },
  { value: 'WATCH', label: 'Apple Watch', optionLabel: 'Tamaño' },
  { value: 'AIRPODS', label: 'AirPods', optionLabel: null },
];

export interface AppleModel {
  slug: string;
  name: string;
  year: number;
  /** Storage for iPhone/iPad/Mac, case size for Watch, empty for AirPods. */
  capacities: string[];
  colors: AppleColor[];
  aliases?: string[];
  /** Defaults to IPHONE. */
  category?: AppleCategory;
}

const C = (key: string, name: string, hex: string, aliases: string[] = []): AppleColor => ({ key, name, hex, aliases });

const BLACK = C('black', 'Negro', '#2f3033', ['black', 'midnight black']);
const WHITE = C('white', 'Blanco', '#f5f4f0', ['white']);
const SILVER = C('silver', 'Plata', '#e3e4e1', ['silver']);
const GOLD = C('gold', 'Oro', '#f4e3c8', ['gold', 'dorado']);
const GRAPHITE = C('graphite', 'Grafito', '#54524f', ['graphite']);
const MIDNIGHT = C('midnight', 'Medianoche', '#232a31', ['midnight']);
const STARLIGHT = C('starlight', 'Blanco estelar', '#f9f3ee', ['starlight', 'luz estelar']);
const TITANIUM_BLACK = C('black-titanium', 'Titanio negro', '#3c3c3d', ['black titanium']);
const TITANIUM_WHITE = C('white-titanium', 'Titanio blanco', '#f2f1ec', ['white titanium']);
const TITANIUM_NATURAL = C('natural-titanium', 'Titanio natural', '#bab4a9', ['natural titanium']);
const RED = (key = 'red') => C(key, 'Rojo (PRODUCT)RED', '#c8102e', ['rojo', 'red', 'product red', '(product)red']);

const GB = (...values: number[]) => values.map((v) => (v >= 1000 ? `${v / 1000} TB` : `${v} GB`));

const IPHONE_MODELS: AppleModel[] = [
  { slug: 'iphone-duo', name: 'iPhone Duo', year: 2026, capacities: GB(256, 512, 1000), colors: [C('night-sky', 'Cielo nocturno', '#2b2f3a', ['night sky']), C('star-white', 'Blanco estrella', '#f3f1ea', ['star white'])], aliases: ['iphone fold'] },
  { slug: 'iphone-18-pro-max', name: 'iPhone 18 Pro Max', year: 2026, capacities: GB(256, 512, 1000, 2000), colors: [C('black', 'Negro', '#2e2e30'), C('burgundy', 'Borgoña', '#6b2433', ['burgundy', 'bordo']), C('glacier', 'Glaciar', '#cfdde6', ['glacier', 'azul glaciar']), SILVER] },
  { slug: 'iphone-18-pro', name: 'iPhone 18 Pro', year: 2026, capacities: GB(256, 512, 1000), colors: [C('black', 'Negro', '#2e2e30'), C('burgundy', 'Borgoña', '#6b2433', ['burgundy', 'bordo']), C('glacier', 'Glaciar', '#cfdde6', ['glacier', 'azul glaciar']), SILVER] },
  { slug: 'iphone-17e', name: 'iPhone 17e', year: 2026, capacities: GB(256, 512), colors: [BLACK, C('pink', 'Rosa', '#f3d4d6', ['pink', 'soft pink', 'rosa suave']), WHITE] },
  { slug: 'iphone-17-pro-max', name: 'iPhone 17 Pro Max', year: 2025, capacities: GB(256, 512, 1000, 2000), colors: [C('cosmic-orange', 'Naranja cósmico', '#f77e2d', ['cosmic orange', 'naranja']), C('deep-blue', 'Azul profundo', '#34405a', ['deep blue', 'azul oscuro']), SILVER] },
  { slug: 'iphone-17-pro', name: 'iPhone 17 Pro', year: 2025, capacities: GB(256, 512, 1000), colors: [C('cosmic-orange', 'Naranja cósmico', '#f77e2d', ['cosmic orange', 'naranja']), C('deep-blue', 'Azul profundo', '#34405a', ['deep blue', 'azul oscuro']), SILVER] },
  { slug: 'iphone-air', name: 'iPhone Air', year: 2025, capacities: GB(256, 512, 1000), colors: [C('space-black', 'Negro espacial', '#2e2e30', ['space black', 'negro']), C('cloud-white', 'Blanco nube', '#f3f3f1', ['cloud white', 'blanco']), C('light-gold', 'Oro claro', '#ece0c8', ['light gold', 'oro', 'dorado']), C('sky-blue', 'Azul cielo', '#dbe9f4', ['sky blue', 'celeste', 'azul'])] },
  { slug: 'iphone-17', name: 'iPhone 17', year: 2025, capacities: GB(256, 512), colors: [BLACK, WHITE, C('lavender', 'Lavanda', '#dfcee9', ['lavender', 'lila', 'violeta']), C('mist-blue', 'Azul niebla', '#96aed1', ['mist blue', 'azul']), C('sage', 'Salvia', '#a9b689', ['sage', 'verde'])] },
  { slug: 'iphone-16e', name: 'iPhone 16e', year: 2025, capacities: GB(128, 256, 512), colors: [BLACK, WHITE] },
  { slug: 'iphone-16-pro-max', name: 'iPhone 16 Pro Max', year: 2024, capacities: GB(256, 512, 1000), colors: [TITANIUM_BLACK, TITANIUM_WHITE, TITANIUM_NATURAL, C('desert-titanium', 'Titanio desierto', '#bfa48f', ['desert titanium'])] },
  { slug: 'iphone-16-pro', name: 'iPhone 16 Pro', year: 2024, capacities: GB(128, 256, 512, 1000), colors: [TITANIUM_BLACK, TITANIUM_WHITE, TITANIUM_NATURAL, C('desert-titanium', 'Titanio desierto', '#bfa48f', ['desert titanium'])] },
  { slug: 'iphone-16-plus', name: 'iPhone 16 Plus', year: 2024, capacities: GB(128, 256, 512), colors: [BLACK, WHITE, C('pink', 'Rosa', '#f2adda', ['pink']), C('teal', 'Verde azulado', '#b0d4d2', ['teal', 'verde']), C('ultramarine', 'Azul ultramar', '#9aadf6', ['ultramarine', 'azul'])] },
  { slug: 'iphone-16', name: 'iPhone 16', year: 2024, capacities: GB(128, 256, 512), colors: [BLACK, WHITE, C('pink', 'Rosa', '#f2adda', ['pink']), C('teal', 'Verde azulado', '#b0d4d2', ['teal', 'verde']), C('ultramarine', 'Azul ultramar', '#9aadf6', ['ultramarine', 'azul'])] },
  { slug: 'iphone-15-pro-max', name: 'iPhone 15 Pro Max', year: 2023, capacities: GB(256, 512, 1000), colors: [TITANIUM_BLACK, TITANIUM_WHITE, TITANIUM_NATURAL, C('blue-titanium', 'Titanio azul', '#394656', ['blue titanium'])] },
  { slug: 'iphone-15-pro', name: 'iPhone 15 Pro', year: 2023, capacities: GB(128, 256, 512, 1000), colors: [TITANIUM_BLACK, TITANIUM_WHITE, TITANIUM_NATURAL, C('blue-titanium', 'Titanio azul', '#394656', ['blue titanium'])] },
  { slug: 'iphone-15-plus', name: 'iPhone 15 Plus', year: 2023, capacities: GB(128, 256, 512), colors: [BLACK, C('blue', 'Azul', '#d4e4ed', ['blue']), C('green', 'Verde', '#e3e9dd', ['green']), C('yellow', 'Amarillo', '#f5e6b8', ['yellow']), C('pink', 'Rosa', '#f2dfe1', ['pink'])] },
  { slug: 'iphone-15', name: 'iPhone 15', year: 2023, capacities: GB(128, 256, 512), colors: [BLACK, C('blue', 'Azul', '#d4e4ed', ['blue']), C('green', 'Verde', '#e3e9dd', ['green']), C('yellow', 'Amarillo', '#f5e6b8', ['yellow']), C('pink', 'Rosa', '#f2dfe1', ['pink'])] },
  { slug: 'iphone-14-pro-max', name: 'iPhone 14 Pro Max', year: 2022, capacities: GB(128, 256, 512, 1000), colors: [C('space-black', 'Negro espacial', '#403e3d', ['space black', 'negro']), SILVER, GOLD, C('deep-purple', 'Morado oscuro', '#594f63', ['deep purple', 'morado', 'violeta'])] },
  { slug: 'iphone-14-pro', name: 'iPhone 14 Pro', year: 2022, capacities: GB(128, 256, 512, 1000), colors: [C('space-black', 'Negro espacial', '#403e3d', ['space black', 'negro']), SILVER, GOLD, C('deep-purple', 'Morado oscuro', '#594f63', ['deep purple', 'morado', 'violeta'])] },
  { slug: 'iphone-14-plus', name: 'iPhone 14 Plus', year: 2022, capacities: GB(128, 256, 512), colors: [MIDNIGHT, STARLIGHT, C('blue', 'Azul', '#a0b4c7', ['blue']), C('purple', 'Violeta', '#e5ddea', ['purple', 'morado']), C('yellow', 'Amarillo', '#f9e479', ['yellow']), RED()] },
  { slug: 'iphone-14', name: 'iPhone 14', year: 2022, capacities: GB(128, 256, 512), colors: [MIDNIGHT, STARLIGHT, C('blue', 'Azul', '#a0b4c7', ['blue']), C('purple', 'Violeta', '#e5ddea', ['purple', 'morado']), C('yellow', 'Amarillo', '#f9e479', ['yellow']), RED()] },
  { slug: 'iphone-13-pro-max', name: 'iPhone 13 Pro Max', year: 2021, capacities: GB(128, 256, 512, 1000), colors: [GRAPHITE, GOLD, SILVER, C('sierra-blue', 'Azul Sierra', '#a7c1d9', ['sierra blue', 'azul']), C('alpine-green', 'Verde alpino', '#576856', ['alpine green', 'verde'])] },
  { slug: 'iphone-13-pro', name: 'iPhone 13 Pro', year: 2021, capacities: GB(128, 256, 512, 1000), colors: [GRAPHITE, GOLD, SILVER, C('sierra-blue', 'Azul Sierra', '#a7c1d9', ['sierra blue', 'azul']), C('alpine-green', 'Verde alpino', '#576856', ['alpine green', 'verde'])] },
  { slug: 'iphone-13', name: 'iPhone 13', year: 2021, capacities: GB(128, 256, 512), colors: [MIDNIGHT, STARLIGHT, C('blue', 'Azul', '#437891', ['blue']), C('pink', 'Rosa', '#faddd7', ['pink']), C('green', 'Verde', '#394c38', ['green']), RED('product-red')] },
  { slug: 'iphone-13-mini', name: 'iPhone 13 mini', year: 2021, capacities: GB(128, 256, 512), colors: [MIDNIGHT, STARLIGHT, C('blue', 'Azul', '#437891', ['blue']), C('pink', 'Rosa', '#faddd7', ['pink']), C('green', 'Verde', '#394c38', ['green']), RED('product-red')] },
  { slug: 'iphone-se-3', name: 'iPhone SE (3.ª gen.)', year: 2022, capacities: GB(64, 128, 256), colors: [MIDNIGHT, STARLIGHT, RED()], aliases: ['iphone se 3', 'iphone se 2022', 'iphone se 3ra generacion', 'iphone se tercera generacion'] },
  { slug: 'iphone-12-pro-max', name: 'iPhone 12 Pro Max', year: 2020, capacities: GB(128, 256, 512), colors: [GRAPHITE, SILVER, GOLD, C('pacific-blue', 'Azul Pacífico', '#2e4a5c', ['pacific blue', 'azul'])] },
  { slug: 'iphone-12-pro', name: 'iPhone 12 Pro', year: 2020, capacities: GB(128, 256, 512), colors: [GRAPHITE, SILVER, GOLD, C('pacific-blue', 'Azul Pacífico', '#2e4a5c', ['pacific blue', 'azul'])] },
  { slug: 'iphone-12', name: 'iPhone 12', year: 2020, capacities: GB(64, 128, 256), colors: [BLACK, WHITE, C('blue', 'Azul', '#023b63', ['blue']), C('green', 'Verde', '#d8efd5', ['green']), C('purple', 'Violeta', '#b7afe6', ['purple', 'morado']), RED()] },
  { slug: 'iphone-12-mini', name: 'iPhone 12 mini', year: 2020, capacities: GB(64, 128, 256), colors: [BLACK, WHITE, C('blue', 'Azul', '#023b63', ['blue']), C('green', 'Verde', '#d8efd5', ['green']), C('purple', 'Violeta', '#b7afe6', ['purple', 'morado']), RED()] },
  { slug: 'iphone-se-2', name: 'iPhone SE (2.ª gen.)', year: 2020, capacities: GB(64, 128, 256), colors: [BLACK, WHITE, RED()], aliases: ['iphone se 2', 'iphone se 2020', 'iphone se 2da generacion', 'iphone se segunda generacion'] },
  { slug: 'iphone-11-pro-max', name: 'iPhone 11 Pro Max', year: 2019, capacities: GB(64, 256, 512), colors: [C('spacegrey', 'Gris espacial', '#535150', ['space gray', 'space grey', 'gris']), SILVER, GOLD, C('midnightgreen', 'Verde noche', '#4e5851', ['midnight green', 'verde medianoche', 'verde'])] },
  { slug: 'iphone-11-pro', name: 'iPhone 11 Pro', year: 2019, capacities: GB(64, 256, 512), colors: [C('spacegrey', 'Gris espacial', '#535150', ['space gray', 'space grey', 'gris']), SILVER, GOLD, C('midnightgreen', 'Verde noche', '#4e5851', ['midnight green', 'verde medianoche', 'verde'])] },
  { slug: 'iphone-11', name: 'iPhone 11', year: 2019, capacities: GB(64, 128, 256), colors: [BLACK, WHITE, C('green', 'Verde', '#aee1cd', ['green']), C('yellow', 'Amarillo', '#ffe681', ['yellow']), C('purple', 'Violeta', '#d1cdda', ['purple', 'morado', 'lila']), RED()] },
];

export const APPLE_CATALOG: AppleModel[] = [...IPHONE_MODELS, ...FAMILY_MODELS];

export function modelCategory(model: AppleModel): AppleCategory {
  return model.category ?? 'IPHONE';
}

export function categoryInfo(category: AppleCategory) {
  return APPLE_CATEGORIES.find((entry) => entry.value === category) ?? APPLE_CATEGORIES[0];
}

/** Lowercase, no accents, alphanumerics only: "iPhone 13 Pro Max" → "iphone13promax". */
export function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const MODEL_INDEX = new Map<string, AppleModel>();
for (const model of APPLE_CATALOG) {
  for (const label of [model.name, model.slug, ...(model.aliases ?? [])]) {
    MODEL_INDEX.set(normalizeName(label), model);
  }
}

export function findAppleModel(name: string | null | undefined): AppleModel | null {
  if (!name) return null;
  const key = normalizeName(name);
  // "Apple iPhone 13 128GB" style input: drop a leading brand and trailing capacity.
  return (
    MODEL_INDEX.get(key) ??
    MODEL_INDEX.get(key.replace(/^apple(?!watch)/, '').replace(/(64|128|256|512|1|2)(gb|tb)$/, '')) ??
    null
  );
}

/** Category of a free-text model: catalog first, then name prefix. */
export function guessCategory(name: string | null | undefined): AppleCategory {
  const found = findAppleModel(name);
  if (found) return modelCategory(found);
  const key = normalizeName(name ?? '').replace(/^apple(?!watch)/, '');
  if (key.startsWith('ipad')) return 'IPAD';
  if (key.startsWith('mac') || key.startsWith('imac')) return 'MAC';
  if (key.startsWith('applewatch') || key.startsWith('watch')) return 'WATCH';
  if (key.startsWith('airpods')) return 'AIRPODS';
  return 'IPHONE';
}

export function catalogModelsFor(category: AppleCategory): AppleModel[] {
  return APPLE_CATALOG.filter((model) => modelCategory(model) === category);
}

export function findAppleColor(model: AppleModel | null, color: string | null | undefined): AppleColor | null {
  if (!model || !color) return null;
  const key = normalizeName(color);
  return (
    model.colors.find((c) => [c.name, c.key, ...(c.aliases ?? [])].some((label) => normalizeName(label) === key)) ?? null
  );
}

export function appleModelImage(model: AppleModel, color?: AppleColor | null): string {
  const chosen = color ?? model.colors[0];
  return `/apple-models/${model.slug}/${chosen.file ?? chosen.key}.webp`;
}

/**
 * Image for a device: the exact color when known, otherwise the model's
 * first color (better than nothing, like a catalog listing). Null when the
 * model isn't in the catalog (older models, typos).
 */
export function catalogImageFor(model: string | null | undefined, color?: string | null): string | null {
  const found = findAppleModel(model);
  if (!found) return null;
  return appleModelImage(found, findAppleColor(found, color));
}
