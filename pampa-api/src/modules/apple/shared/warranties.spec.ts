import {
  DEFAULT_WARRANTY_SETTINGS,
  DEFAULT_WARRANTY_TERMS,
  parseWarrantySettings,
  resolveWarrantyDays,
  warrantyNumber,
} from './warranties';

describe('warranty settings', () => {
  it('falls back to the defaults when nothing is configured', () => {
    expect(parseWarrantySettings(null)).toEqual(DEFAULT_WARRANTY_SETTINGS);
  });

  it('keeps valid values and ignores invalid ones', () => {
    const settings = parseWarrantySettings({
      days: { NEW_SEALED: 730, USED: 0, NEW_OPEN: -5, REFURBISHED: 'x' },
      terms: '  Cubre fallas de fábrica durante el plazo indicado.  ',
    });
    expect(settings.days).toEqual({
      NEW_SEALED: 730,
      USED: 0,
      NEW_OPEN: DEFAULT_WARRANTY_SETTINGS.days.NEW_OPEN,
      REFURBISHED: DEFAULT_WARRANTY_SETTINGS.days.REFURBISHED,
    });
    expect(settings.terms).toBe(
      'Cubre fallas de fábrica durante el plazo indicado.',
    );
  });

  it('uses the default terms when they are blank', () => {
    expect(parseWarrantySettings({ terms: '   ' }).terms).toBe(
      DEFAULT_WARRANTY_TERMS,
    );
  });
});

describe('resolveWarrantyDays', () => {
  const settings = parseWarrantySettings({
    days: { NEW_SEALED: 365, NEW_OPEN: 180, USED: 90, REFURBISHED: 120 },
  });

  it('prefers the days chosen at the point of sale', () => {
    expect(resolveWarrantyDays(settings, 'USED', 60, 30)).toBe(30);
    expect(resolveWarrantyDays(settings, 'USED', 60, 0)).toBe(0);
  });

  it('then the unit own days', () => {
    expect(resolveWarrantyDays(settings, 'USED', 60, undefined)).toBe(60);
  });

  it('then the company default for the condition', () => {
    expect(resolveWarrantyDays(settings, 'REFURBISHED', null)).toBe(120);
    expect(resolveWarrantyDays(settings, 'NEW_SEALED', undefined, null)).toBe(
      365,
    );
  });

  it('formats the certificate number', () => {
    expect(warrantyNumber(BigInt(42))).toBe('GAR-000042');
  });
});
