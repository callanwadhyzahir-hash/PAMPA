import { normalizeLock } from './repair-lock';

describe('normalizeLock', () => {
  it('leaves the lock untouched when nothing is sent', () => {
    expect(normalizeLock(undefined, undefined)).toBeUndefined();
  });

  it('clears the code for unlocked phones', () => {
    expect(normalizeLock('NONE', '1234')).toEqual({
      lock_type: 'NONE',
      lock_code: null,
    });
  });

  it('accepts a numeric PIN and rejects letters', () => {
    expect(normalizeLock('PIN', '123456')?.lock_code).toBe('123456');
    expect(() => normalizeLock('PIN', '12ab')).toThrow('PIN');
  });

  it('accepts any password text', () => {
    expect(normalizeLock('PASSWORD', 'Casa 2024!')?.lock_code).toBe(
      'Casa 2024!',
    );
  });

  it('accepts a pattern of 4 or more distinct dots', () => {
    expect(normalizeLock('PATTERN', '1-5-9-6')?.lock_code).toBe('1-5-9-6');
    expect(normalizeLock('PATTERN', '7-4-1-2-3-6-9-8-5')?.lock_code).toBe(
      '7-4-1-2-3-6-9-8-5',
    );
  });

  it('rejects short, repeated or out of grid patterns', () => {
    expect(() => normalizeLock('PATTERN', '1-2-3')).toThrow();
    expect(() => normalizeLock('PATTERN', '1-2-1-3')).toThrow();
    expect(() => normalizeLock('PATTERN', '0-1-2-3')).toThrow();
  });

  it('requires a code when the phone is locked', () => {
    expect(() => normalizeLock('PATTERN', '')).toThrow('patrón');
    expect(() => normalizeLock('PASSWORD', undefined)).toThrow('código');
  });
});
