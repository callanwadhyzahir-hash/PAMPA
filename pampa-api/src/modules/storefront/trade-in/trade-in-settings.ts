import type { Prisma } from '@prisma/client';

/**
 * Online trade-in ("plan canje") pricing, configured by the seller.
 *
 * value (USD) = buy price of model+capacity (an "Impecable" unit, battery 95%+)
 *             × condition% × battery% (× fault% when something fails)
 *             + accessory bonuses, rounded down to a multiple of 5.
 * Unlocked (no iCloud / carrier lock) is mandatory. Models without a price
 * are not accepted.
 */

export const TRADE_IN_CONDITIONS = [
  'IMPECABLE',
  'COMO_NUEVO',
  'MUY_BUENO',
  'BUENO',
  'CON_DETALLES',
] as const;
export type TradeInCondition = (typeof TRADE_IN_CONDITIONS)[number];

export const TRADE_IN_BATTERY = ['B95', 'B90', 'B85', 'B82', 'LOW'] as const;
export type TradeInBattery = (typeof TRADE_IN_BATTERY)[number];

export const TRADE_IN_ACCESSORIES = ['BOX', 'CABLE', 'CHARGER'] as const;
export type TradeInAccessory = (typeof TRADE_IN_ACCESSORIES)[number];

export const CONDITION_INFO: Record<
  TradeInCondition,
  { label: string; detail: string }
> = {
  IMPECABLE: {
    label: 'Impecable',
    detail: 'Sin una sola marca, como nuevo de caja.',
  },
  COMO_NUEVO: {
    label: 'Como nuevo',
    detail: 'Sin marcas visibles a simple vista.',
  },
  MUY_BUENO: { label: 'Muy bueno', detail: 'Marcas mínimas de uso.' },
  BUENO: { label: 'Bueno', detail: 'Rayones o detalles leves.' },
  CON_DETALLES: {
    label: 'Con detalles',
    detail: 'Golpes o rayones visibles. Pantalla y vidrio trasero sin roturas.',
  },
};

export const BATTERY_INFO: Record<TradeInBattery, string> = {
  B95: '95% – 100%',
  B90: '90% – 94%',
  B85: '85% – 89%',
  B82: '82% – 84%',
  LOW: 'Menos de 82% o "Servicio"',
};

export const ACCESSORY_INFO: Record<TradeInAccessory, string> = {
  BOX: 'Caja original',
  CABLE: 'Cable original',
  CHARGER: 'Cargador',
};

export interface TradeInSettings {
  enabled: boolean;
  /** Hours a quote stays valid. */
  validityHours: number;
  /** USD buy price: prices[model][capacity]. */
  prices: Record<string, Record<string, number>>;
  conditionPercent: Record<TradeInCondition, number>;
  batteryPercent: Record<TradeInBattery, number>;
  /** % of the value kept when something doesn't work; 0 = not accepted online. */
  faultPercent: number;
  accessoryBonusUsd: Record<TradeInAccessory, number>;
  /** Free text shown under the quote (e.g. where to bring the phone). */
  notes: string;
}

export const DEFAULT_TRADE_IN_SETTINGS: TradeInSettings = {
  enabled: false,
  validityHours: 24,
  prices: {},
  conditionPercent: {
    IMPECABLE: 100,
    COMO_NUEVO: 95,
    MUY_BUENO: 88,
    BUENO: 80,
    CON_DETALLES: 65,
  },
  batteryPercent: { B95: 100, B90: 95, B85: 90, B82: 85, LOW: 75 },
  faultPercent: 50,
  accessoryBonusUsd: { BOX: 10, CABLE: 3, CHARGER: 5 },
  notes: '',
};

function percent(value: unknown, fallback: number) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : fallback;
}

function usd(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n < 100_000
    ? Math.round(n * 100) / 100
    : null;
}

/** Defensive read of catalog.trade_in_settings (JSONB written by older versions too). */
export function parseTradeInSettings(
  raw: Prisma.JsonValue | null | undefined,
): TradeInSettings {
  const source = (
    raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  ) as Record<string, unknown>;
  const d = DEFAULT_TRADE_IN_SETTINGS;
  const prices: TradeInSettings['prices'] = {};
  const rawPrices = source.prices;
  if (rawPrices && typeof rawPrices === 'object' && !Array.isArray(rawPrices)) {
    for (const [model, capacities] of Object.entries(
      rawPrices as Record<string, unknown>,
    )) {
      if (
        !capacities ||
        typeof capacities !== 'object' ||
        Array.isArray(capacities)
      )
        continue;
      const row: Record<string, number> = {};
      for (const [capacity, value] of Object.entries(
        capacities as Record<string, unknown>,
      )) {
        const price = usd(value);
        if (price !== null) row[capacity.slice(0, 20)] = price;
      }
      if (Object.keys(row).length) prices[model.slice(0, 100)] = row;
    }
  }
  const condition = (source.conditionPercent ?? {}) as Record<string, unknown>;
  const battery = (source.batteryPercent ?? {}) as Record<string, unknown>;
  const accessories = (source.accessoryBonusUsd ?? {}) as Record<
    string,
    unknown
  >;
  const hours = Number(source.validityHours);
  return {
    enabled: source.enabled === true,
    validityHours:
      Number.isInteger(hours) && hours >= 1 && hours <= 720
        ? hours
        : d.validityHours,
    prices,
    conditionPercent: Object.fromEntries(
      TRADE_IN_CONDITIONS.map((key) => [
        key,
        percent(condition[key], d.conditionPercent[key]),
      ]),
    ) as TradeInSettings['conditionPercent'],
    batteryPercent: Object.fromEntries(
      TRADE_IN_BATTERY.map((key) => [
        key,
        percent(battery[key], d.batteryPercent[key]),
      ]),
    ) as TradeInSettings['batteryPercent'],
    faultPercent: percent(source.faultPercent, d.faultPercent),
    accessoryBonusUsd: Object.fromEntries(
      TRADE_IN_ACCESSORIES.map((key) => [
        key,
        // Absent = default bonus; an explicit 0 (or invalid) = no bonus.
        accessories[key] === undefined
          ? d.accessoryBonusUsd[key]
          : (usd(accessories[key]) ?? 0),
      ]),
    ) as TradeInSettings['accessoryBonusUsd'],
    notes: typeof source.notes === 'string' ? source.notes.slice(0, 1000) : '',
  };
}

export interface TradeInAnswers {
  model: string;
  capacity: string;
  color?: string;
  condition: TradeInCondition;
  battery: TradeInBattery;
  unlocked: boolean;
  works: boolean;
  accessories: TradeInAccessory[];
}

export type TradeInQuoteResult =
  { accepted: true; valueUsd: number } | { accepted: false; reason: string };

export function computeTradeInValue(
  settings: TradeInSettings,
  answers: TradeInAnswers,
): TradeInQuoteResult {
  const base = settings.prices[answers.model]?.[answers.capacity];
  if (!base) {
    return {
      accepted: false,
      reason: 'Por ahora no tomamos ese modelo o capacidad en canje online.',
    };
  }
  if (!answers.unlocked) {
    return {
      accepted: false,
      reason:
        'Solo tomamos equipos liberados y sin cuenta de iCloud. Desvinculalo y volvé a cotizar.',
    };
  }
  if (!answers.works && settings.faultPercent === 0) {
    return {
      accepted: false,
      reason: 'Los equipos con fallas se cotizan en el local. Escribinos.',
    };
  }
  let value =
    (base *
      settings.conditionPercent[answers.condition] *
      settings.batteryPercent[answers.battery]) /
    10_000;
  if (!answers.works) value = (value * settings.faultPercent) / 100;
  for (const accessory of new Set(answers.accessories)) {
    value += settings.accessoryBonusUsd[accessory] ?? 0;
  }
  const rounded = Math.floor(value / 5) * 5;
  if (rounded <= 0) {
    return {
      accepted: false,
      reason: 'Ese equipo no tiene valor de canje online. Consultanos.',
    };
  }
  return { accepted: true, valueUsd: rounded };
}

/** Options the store shows: only models/capacities with a price. */
export function publicTradeInModels(settings: TradeInSettings) {
  return Object.entries(settings.prices).map(([model, capacities]) => ({
    model,
    capacities: Object.keys(capacities),
  }));
}
