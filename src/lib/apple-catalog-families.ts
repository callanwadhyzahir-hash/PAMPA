import type { AppleColor, AppleModel } from './apple-catalog';

/**
 * iPad, Mac, Apple Watch and AirPods models (≈2020 onwards) with official
 * colors and one image per color under /public/apple-models/<slug>/<key>.webp.
 * Colors without an image of their own point to a sibling via `file`.
 * Watch "capacities" are case sizes; AirPods have none.
 */

const C = (key: string, name: string, hex: string, aliases: string[] = [], file?: string): AppleColor => ({
  key,
  name,
  hex,
  aliases,
  file,
});

const GB = (...values: number[]) => values.map((v) => (v >= 1000 ? `${v / 1000} TB` : `${v} GB`));
const MM = (...values: number[]) => values.map((v) => `${v} mm`);

const SILVER = C('silver', 'Plata', '#e3e4e5', ['silver']);
const SPACE_GRAY = C('space-gray', 'Gris espacial', '#7d7e80', ['space gray', 'space grey', 'gris']);
const SPACE_BLACK = C('space-black', 'Negro espacial', '#2e2c2e', ['space black', 'negro']);
const STARLIGHT = C('starlight', 'Blanco estelar', '#f0e4d3', ['starlight', 'luz estelar']);
const MIDNIGHT = C('midnight', 'Medianoche', '#2e3642', ['midnight']);
const BLUE = C('blue', 'Azul', '#a7c1d9', ['blue']);
const PINK = C('pink', 'Rosa', '#f4c6c8', ['pink']);
const PURPLE = C('purple', 'Violeta', '#c5b8dc', ['purple', 'morado', 'lila']);
const YELLOW = C('yellow', 'Amarillo', '#f9e480', ['yellow']);
const GOLD = C('gold', 'Oro', '#f2dcc2', ['gold', 'dorado']);
const GREEN = C('green', 'Verde', '#b7c9b1', ['green']);
const SKY_BLUE = C('sky-blue', 'Azul cielo', '#b9cfe0', ['sky blue', 'celeste']);
const WHITE = C('white', 'Blanco', '#f5f5f7', ['white']);

const AIR_M = [BLUE, PURPLE, SPACE_GRAY, STARLIGHT];
const MAC_AIR_MX = [MIDNIGHT, SILVER, SPACE_GRAY, STARLIGHT];
const MAC_AIR_M4 = [MIDNIGHT, SILVER, SKY_BLUE, STARLIGHT];
const IMAC = [BLUE, GREEN, C('orange', 'Naranja', '#f5a86b', ['orange']), PINK, PURPLE, SILVER, YELLOW];
const PRO_TB = GB(512, 1000, 2000, 4000, 8000);

const IPAD: AppleModel[] = [
  { slug: 'ipad-pro-13-m5', name: 'iPad Pro 13" (M5)', year: 2025, capacities: GB(256, 512, 1000, 2000), colors: [SPACE_BLACK, SILVER] },
  { slug: 'ipad-pro-11-m5', name: 'iPad Pro 11" (M5)', year: 2025, capacities: GB(256, 512, 1000, 2000), colors: [SPACE_BLACK, SILVER] },
  { slug: 'ipad-pro-13-m4', name: 'iPad Pro 13" (M4)', year: 2024, capacities: GB(256, 512, 1000, 2000), colors: [SPACE_BLACK, SILVER] },
  { slug: 'ipad-pro-11-m4', name: 'iPad Pro 11" (M4)', year: 2024, capacities: GB(256, 512, 1000, 2000), colors: [SPACE_BLACK, SILVER] },
  { slug: 'ipad-pro-12-9-6', name: 'iPad Pro 12,9" (6.ª gen.)', year: 2022, capacities: GB(128, 256, 512, 1000, 2000), colors: [SPACE_GRAY, SILVER], aliases: ['ipad pro 12.9 6'] },
  { slug: 'ipad-pro-11-4', name: 'iPad Pro 11" (4.ª gen.)', year: 2022, capacities: GB(128, 256, 512, 1000, 2000), colors: [SPACE_GRAY, SILVER] },
  { slug: 'ipad-pro-12-9-5', name: 'iPad Pro 12,9" (5.ª gen.)', year: 2021, capacities: GB(128, 256, 512, 1000, 2000), colors: [SPACE_GRAY, SILVER], aliases: ['ipad pro 12.9 5'] },
  { slug: 'ipad-pro-11-3', name: 'iPad Pro 11" (3.ª gen.)', year: 2021, capacities: GB(128, 256, 512, 1000, 2000), colors: [SPACE_GRAY, SILVER] },
  { slug: 'ipad-air-13-m4', name: 'iPad Air 13" (M4)', year: 2026, capacities: GB(128, 256, 512, 1000), colors: AIR_M },
  { slug: 'ipad-air-11-m4', name: 'iPad Air 11" (M4)', year: 2026, capacities: GB(128, 256, 512, 1000), colors: AIR_M },
  { slug: 'ipad-air-13-m3', name: 'iPad Air 13" (M3)', year: 2025, capacities: GB(128, 256, 512, 1000), colors: AIR_M },
  { slug: 'ipad-air-11-m3', name: 'iPad Air 11" (M3)', year: 2025, capacities: GB(128, 256, 512, 1000), colors: AIR_M },
  { slug: 'ipad-air-13-m2', name: 'iPad Air 13" (M2)', year: 2024, capacities: GB(128, 256, 512, 1000), colors: AIR_M },
  { slug: 'ipad-air-11-m2', name: 'iPad Air 11" (M2)', year: 2024, capacities: GB(128, 256, 512, 1000), colors: AIR_M },
  { slug: 'ipad-air-5', name: 'iPad Air (5.ª gen.)', year: 2022, capacities: GB(64, 256), colors: [SPACE_GRAY, STARLIGHT, PINK, PURPLE, BLUE], aliases: ['ipad air 5', 'ipad air m1'] },
  { slug: 'ipad-air-4', name: 'iPad Air (4.ª gen.)', year: 2020, capacities: GB(64, 256), colors: [SPACE_GRAY, SILVER, C('gold', 'Oro rosa', '#f2d5c9', ['rose gold', 'oro rosa']), GREEN, SKY_BLUE], aliases: ['ipad air 4'] },
  { slug: 'ipad-mini-a20-pro', name: 'iPad mini (A20 Pro)', year: 2026, capacities: GB(128, 256, 512), colors: [MIDNIGHT, STARLIGHT] },
  { slug: 'ipad-mini-a17-pro', name: 'iPad mini (A17 Pro)', year: 2024, capacities: GB(128, 256, 512), colors: [SPACE_GRAY, BLUE, PURPLE, STARLIGHT], aliases: ['ipad mini 7'] },
  { slug: 'ipad-mini-6', name: 'iPad mini (6.ª gen.)', year: 2021, capacities: GB(64, 256), colors: [SPACE_GRAY, PINK, PURPLE, STARLIGHT], aliases: ['ipad mini 6'] },
  { slug: 'ipad-a16', name: 'iPad (A16)', year: 2025, capacities: GB(128, 256, 512), colors: [BLUE, PINK, YELLOW, SILVER], aliases: ['ipad 11', 'ipad 11 gen'] },
  { slug: 'ipad-10', name: 'iPad (10.ª gen.)', year: 2022, capacities: GB(64, 256), colors: [BLUE, PINK, YELLOW, SILVER], aliases: ['ipad 10', 'ipad 10 gen'] },
  { slug: 'ipad-9', name: 'iPad (9.ª gen.)', year: 2021, capacities: GB(64, 256), colors: [SPACE_GRAY, SILVER], aliases: ['ipad 9', 'ipad 9 gen'] },
].map((model) => ({ ...model, category: 'IPAD' as const }));

const MAC: AppleModel[] = [
  { slug: 'macbook-air-15-m5', name: 'MacBook Air 15" (M5)', year: 2026, capacities: GB(256, 512, 1000, 2000), colors: MAC_AIR_M4 },
  { slug: 'macbook-air-13-m5', name: 'MacBook Air 13" (M5)', year: 2026, capacities: GB(256, 512, 1000, 2000), colors: MAC_AIR_M4 },
  { slug: 'macbook-air-15-m4', name: 'MacBook Air 15" (M4)', year: 2025, capacities: GB(256, 512, 1000, 2000), colors: MAC_AIR_M4 },
  { slug: 'macbook-air-13-m4', name: 'MacBook Air 13" (M4)', year: 2025, capacities: GB(256, 512, 1000, 2000), colors: MAC_AIR_M4 },
  { slug: 'macbook-air-15-m3', name: 'MacBook Air 15" (M3)', year: 2024, capacities: GB(256, 512, 1000, 2000), colors: MAC_AIR_MX },
  { slug: 'macbook-air-13-m3', name: 'MacBook Air 13" (M3)', year: 2024, capacities: GB(256, 512, 1000, 2000), colors: MAC_AIR_MX },
  { slug: 'macbook-air-15-m2', name: 'MacBook Air 15" (M2)', year: 2023, capacities: GB(256, 512, 1000, 2000), colors: MAC_AIR_MX },
  { slug: 'macbook-air-13-m2', name: 'MacBook Air 13" (M2)', year: 2022, capacities: GB(256, 512, 1000, 2000), colors: MAC_AIR_MX, aliases: ['macbook air m2'] },
  { slug: 'macbook-air-13-m1', name: 'MacBook Air 13" (M1)', year: 2020, capacities: GB(256, 512, 1000, 2000), colors: [SPACE_GRAY, SILVER, GOLD], aliases: ['macbook air m1'] },
  { slug: 'macbook-neo', name: 'MacBook Neo', year: 2026, capacities: GB(256, 512), colors: [SILVER, C('blush', 'Rubor', '#efcfc6', ['blush']), C('citrus', 'Cítrico', '#e3e98a', ['citrus']), C('indigo', 'Índigo', '#4b5a8c', ['indigo'])] },
  { slug: 'macbook-pro-16-m5', name: 'MacBook Pro 16" (M5)', year: 2025, capacities: PRO_TB, colors: [SPACE_BLACK, SILVER] },
  { slug: 'macbook-pro-14-m5', name: 'MacBook Pro 14" (M5)', year: 2025, capacities: PRO_TB, colors: [SPACE_BLACK, SILVER] },
  { slug: 'macbook-pro-16-m4', name: 'MacBook Pro 16" (M4 Pro/Max)', year: 2024, capacities: PRO_TB, colors: [SPACE_BLACK, SILVER], aliases: ['macbook pro 16 m4'] },
  { slug: 'macbook-pro-14-m4', name: 'MacBook Pro 14" (M4)', year: 2024, capacities: PRO_TB, colors: [SPACE_BLACK, SILVER], aliases: ['macbook pro 14 m4 pro', 'macbook pro 14 m4 max'] },
  { slug: 'macbook-pro-16-m3', name: 'MacBook Pro 16" (M3 Pro/Max)', year: 2023, capacities: PRO_TB, colors: [SPACE_BLACK, SILVER], aliases: ['macbook pro 16 m3'] },
  { slug: 'macbook-pro-14-m3', name: 'MacBook Pro 14" (M3)', year: 2023, capacities: PRO_TB, colors: [SPACE_BLACK, SPACE_GRAY, SILVER], aliases: ['macbook pro 14 m3 pro', 'macbook pro 14 m3 max'] },
  { slug: 'macbook-pro-16-m2', name: 'MacBook Pro 16" (M2 Pro/Max)', year: 2023, capacities: PRO_TB, colors: [SPACE_GRAY, SILVER], aliases: ['macbook pro 16 m2'] },
  { slug: 'macbook-pro-14-m2', name: 'MacBook Pro 14" (M2 Pro/Max)', year: 2023, capacities: PRO_TB, colors: [SPACE_GRAY, SILVER], aliases: ['macbook pro 14 m2'] },
  { slug: 'macbook-pro-16-m1', name: 'MacBook Pro 16" (M1 Pro/Max)', year: 2021, capacities: PRO_TB, colors: [SPACE_GRAY, SILVER], aliases: ['macbook pro 16 m1'] },
  { slug: 'macbook-pro-14-m1', name: 'MacBook Pro 14" (M1 Pro/Max)', year: 2021, capacities: PRO_TB, colors: [SPACE_GRAY, SILVER], aliases: ['macbook pro 14 m1'] },
  { slug: 'macbook-pro-13-m2', name: 'MacBook Pro 13" (M2)', year: 2022, capacities: GB(256, 512, 1000, 2000), colors: [SPACE_GRAY, SILVER] },
  { slug: 'macbook-pro-13-m1', name: 'MacBook Pro 13" (M1)', year: 2020, capacities: GB(256, 512, 1000, 2000), colors: [SPACE_GRAY, SILVER] },
  { slug: 'imac-24-m4', name: 'iMac 24" (M4)', year: 2024, capacities: GB(256, 512, 1000, 2000), colors: IMAC },
  { slug: 'imac-24-m3', name: 'iMac 24" (M3)', year: 2023, capacities: GB(256, 512, 1000, 2000), colors: IMAC },
  { slug: 'imac-24-m1', name: 'iMac 24" (M1)', year: 2021, capacities: GB(256, 512, 1000, 2000), colors: IMAC },
  { slug: 'mac-mini-m4', name: 'Mac mini (M4)', year: 2024, capacities: GB(256, 512, 1000, 2000, 4000), colors: [SILVER], aliases: ['mac mini m4 pro'] },
  { slug: 'mac-mini-m2', name: 'Mac mini (M2)', year: 2023, capacities: GB(256, 512, 1000, 2000, 4000), colors: [SILVER], aliases: ['mac mini m2 pro'] },
  { slug: 'mac-mini-m1', name: 'Mac mini (M1)', year: 2020, capacities: GB(256, 512, 1000, 2000), colors: [SILVER] },
  { slug: 'mac-studio-m4', name: 'Mac Studio (M4 Max / M3 Ultra)', year: 2025, capacities: PRO_TB, colors: [SILVER], aliases: ['mac studio m4', 'mac studio m3 ultra'] },
  { slug: 'mac-studio-m2', name: 'Mac Studio (M2)', year: 2023, capacities: PRO_TB, colors: [SILVER], aliases: ['mac studio m2 max', 'mac studio m2 ultra', 'mac studio m1'] },
].map((model) => ({ ...model, category: 'MAC' as const }));

const JET_BLACK = C('jet-black', 'Negro azabache', '#1d1d1f', ['jet black']);
const ROSE_GOLD = C('rose-gold', 'Oro rosa', '#f0cfc0', ['rose gold']);
const TI_GOLD = C('titanium-gold', 'Titanio oro', '#d7bd93', ['gold titanium']);
const TI_NATURAL = C('titanium-natural', 'Titanio natural', '#c2bcb2', ['natural titanium']);
const TI_SLATE = C('titanium-slate', 'Titanio pizarra', '#4b4a4c', ['slate titanium']);
const ULTRA = [C('black', 'Titanio negro', '#2c2c2e', ['black titanium', 'negro']), C('natural', 'Titanio natural', '#c2bcb2', ['natural titanium', 'natural'])];

const WATCH: AppleModel[] = [
  { slug: 'apple-watch-ultra-4', name: 'Apple Watch Ultra 4', year: 2026, capacities: MM(49), colors: ULTRA },
  { slug: 'apple-watch-ultra-3', name: 'Apple Watch Ultra 3', year: 2025, capacities: MM(49), colors: ULTRA },
  { slug: 'apple-watch-ultra-2', name: 'Apple Watch Ultra 2', year: 2023, capacities: MM(49), colors: ULTRA },
  { slug: 'apple-watch-ultra', name: 'Apple Watch Ultra', year: 2022, capacities: MM(49), colors: [ULTRA[1]] },
  {
    slug: 'apple-watch-series-12',
    name: 'Apple Watch Series 12',
    year: 2026,
    capacities: MM(42, 46),
    colors: [
      C('black', 'Negro', '#1d1d1f', ['black']),
      C('space-gray', 'Gris espacial', '#5c5d60', ['space gray']),
      C('dark-bronze', 'Bronce oscuro', '#6b5546', ['dark bronze']),
      C('light-gold', 'Oro claro', '#e9d7b8', ['light gold']),
      C('night-blue', 'Cerámica azul noche', '#27344d', ['night blue']),
      C('pearl-white', 'Cerámica blanco perla', '#f1efe9', ['pearl white']),
      TI_NATURAL,
      C('radiant-gold', 'Titanio oro radiante', '#dcc08f', ['radiant gold']),
    ],
  },
  { slug: 'apple-watch-series-11', name: 'Apple Watch Series 11', year: 2025, capacities: MM(42, 46), colors: [JET_BLACK, C('space-gray', 'Gris espacial', '#5c5d60', ['space gray']), ROSE_GOLD, SILVER, TI_SLATE, TI_NATURAL, TI_GOLD] },
  { slug: 'apple-watch-series-10', name: 'Apple Watch Series 10', year: 2024, capacities: MM(42, 46), colors: [JET_BLACK, ROSE_GOLD, SILVER, TI_SLATE, TI_NATURAL, TI_GOLD] },
  { slug: 'apple-watch-series-9', name: 'Apple Watch Series 9', year: 2023, capacities: MM(41, 45), colors: [MIDNIGHT, C('starlight', 'Blanco estelar', '#f0e4d3', ['starlight'], 'midnight'), C('silver', 'Plata', '#e3e4e5', ['silver'], 'midnight'), C('pink', 'Rosa', '#f4c6c8', ['pink'], 'midnight'), C('red', 'Rojo (PRODUCT)RED', '#c8102e', ['rojo', 'red'], 'midnight')] },
  { slug: 'apple-watch-series-8', name: 'Apple Watch Series 8', year: 2022, capacities: MM(41, 45), colors: [MIDNIGHT, C('starlight', 'Blanco estelar', '#f0e4d3', ['starlight'], 'midnight'), C('silver', 'Plata', '#e3e4e5', ['silver'], 'midnight'), C('red', 'Rojo (PRODUCT)RED', '#c8102e', ['rojo', 'red'], 'midnight')] },
  { slug: 'apple-watch-series-7', name: 'Apple Watch Series 7', year: 2021, capacities: MM(41, 45), colors: [GREEN, C('midnight', 'Medianoche', '#2e3642', ['midnight'], 'green'), C('starlight', 'Blanco estelar', '#f0e4d3', ['starlight'], 'green'), C('blue', 'Azul', '#3d4f6d', ['blue'], 'green'), C('red', 'Rojo (PRODUCT)RED', '#c8102e', ['rojo', 'red'], 'green')] },
  { slug: 'apple-watch-se-3', name: 'Apple Watch SE (3.ª gen.)', year: 2025, capacities: MM(40, 44), colors: [MIDNIGHT, STARLIGHT], aliases: ['apple watch se 3'] },
  { slug: 'apple-watch-se-2', name: 'Apple Watch SE (2.ª gen.)', year: 2022, capacities: MM(40, 44), colors: [MIDNIGHT, SILVER, STARLIGHT], aliases: ['apple watch se 2', 'apple watch se'] },
].map((model) => ({ ...model, category: 'WATCH' as const }));

const AIRPODS: AppleModel[] = [
  { slug: 'airpods-max', name: 'AirPods Max', year: 2024, capacities: [], colors: [MIDNIGHT, STARLIGHT, BLUE, PURPLE, C('orange', 'Naranja', '#f5a86b', ['orange'])] },
  { slug: 'airpods-pro-3', name: 'AirPods Pro 3', year: 2025, capacities: [], colors: [WHITE] },
  { slug: 'airpods-pro-2', name: 'AirPods Pro (2.ª gen.)', year: 2022, capacities: [], colors: [WHITE], aliases: ['airpods pro 2'] },
  { slug: 'airpods-5', name: 'AirPods (5.ª gen.)', year: 2026, capacities: [], colors: [WHITE], aliases: ['airpods 5'] },
  { slug: 'airpods-4-anc', name: 'AirPods 4 con cancelación de ruido', year: 2024, capacities: [], colors: [WHITE], aliases: ['airpods 4 anc'] },
  { slug: 'airpods-4', name: 'AirPods 4', year: 2024, capacities: [], colors: [WHITE], aliases: ['airpods (4.ª gen.)', 'airpods 4 gen'] },
  { slug: 'airpods-3', name: 'AirPods (3.ª gen.)', year: 2021, capacities: [], colors: [WHITE], aliases: ['airpods 3'] },
  { slug: 'airpods-2', name: 'AirPods (2.ª gen.)', year: 2019, capacities: [], colors: [WHITE], aliases: ['airpods 2'] },
].map((model) => ({ ...model, category: 'AIRPODS' as const }));

export const FAMILY_MODELS: AppleModel[] = [...IPAD, ...MAC, ...WATCH, ...AIRPODS];
