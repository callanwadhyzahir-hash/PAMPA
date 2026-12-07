import {
  DEFAULT_TRADE_IN_SETTINGS,
  computeTradeInValue,
  parseTradeInSettings,
  publicTradeInModels,
  type TradeInAnswers,
} from './trade-in-settings';

const settings = parseTradeInSettings({
  enabled: true,
  prices: { 'iPhone 13 Pro': { '128 GB': 400, '256 GB': 'x' } },
});

const answers: TradeInAnswers = {
  model: 'iPhone 13 Pro',
  capacity: '128 GB',
  condition: 'IMPECABLE',
  battery: 'B95',
  unlocked: true,
  works: true,
  accessories: [],
};

describe('parseTradeInSettings', () => {
  it('fills defaults and drops invalid prices', () => {
    expect(settings.conditionPercent).toEqual(
      DEFAULT_TRADE_IN_SETTINGS.conditionPercent,
    );
    expect(settings.prices).toEqual({ 'iPhone 13 Pro': { '128 GB': 400 } });
    expect(parseTradeInSettings(null).enabled).toBe(false);
    expect(
      parseTradeInSettings({ conditionPercent: { BUENO: 500 } })
        .conditionPercent.BUENO,
    ).toBe(80);
  });

  it('only lists priced models', () => {
    expect(publicTradeInModels(settings)).toEqual([
      { model: 'iPhone 13 Pro', capacities: ['128 GB'] },
    ]);
  });
});

describe('computeTradeInValue', () => {
  it('gives the full price for an impeccable unit', () => {
    expect(computeTradeInValue(settings, answers)).toEqual({
      accepted: true,
      valueUsd: 400,
    });
  });

  it('applies condition, battery and accessories, rounding down to 5', () => {
    // 400 × 80% × 90% = 288 + box 10 + charger 5 = 303 → 300
    expect(
      computeTradeInValue(settings, {
        ...answers,
        condition: 'BUENO',
        battery: 'B85',
        accessories: ['BOX', 'CHARGER', 'BOX'],
      }),
    ).toEqual({ accepted: true, valueUsd: 300 });
  });

  it('keeps the fault percentage when something fails', () => {
    expect(computeTradeInValue(settings, { ...answers, works: false })).toEqual(
      { accepted: true, valueUsd: 200 },
    );
    expect(
      computeTradeInValue(
        { ...settings, faultPercent: 0 },
        { ...answers, works: false },
      ).accepted,
    ).toBe(false);
  });

  it('rejects locked units and unpriced models', () => {
    expect(
      computeTradeInValue(settings, { ...answers, unlocked: false }).accepted,
    ).toBe(false);
    expect(
      computeTradeInValue(settings, { ...answers, capacity: '256 GB' })
        .accepted,
    ).toBe(false);
    expect(
      computeTradeInValue(settings, { ...answers, model: 'iPhone 11' })
        .accepted,
    ).toBe(false);
  });
});
