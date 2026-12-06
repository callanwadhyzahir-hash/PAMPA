import { isValidImei, normalizeImei } from './imei';

describe('IMEI helpers', () => {
  it('accepts a 15-digit IMEI with a valid Luhn check digit', () => {
    expect(isValidImei('490154203237518')).toBe(true);
    expect(isValidImei('35-209900-176148-1')).toBe(true);
  });

  it('rejects typos, wrong lengths and letters', () => {
    expect(isValidImei('490154203237519')).toBe(false);
    expect(isValidImei('49015420323751')).toBe(false);
    expect(isValidImei('ABCDEFGHIJKLMNO')).toBe(false);
  });

  it('keeps digits only', () => {
    expect(normalizeImei(' 35 209900 176148 1 ')).toBe('352099001761481');
  });
});
