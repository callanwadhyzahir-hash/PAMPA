import { AiUnclearAudioError } from '../ai.errors';
import { parseRepairIntake } from './repair-intake.types';

const parse = (data: unknown) => parseRepairIntake(JSON.stringify(data));

describe('parseRepairIntake', () => {
  it('normalizes phone, lock, amounts and dates', () => {
    const fields = parse({
      customerName: '  Ana  López ',
      customerPhone: '383 412-3456',
      lockType: 'PIN',
      lockCode: '12 34',
      estimateAmount: 45000,
      promisedAt: '2026-12-18',
    });
    expect(fields).toMatchObject({
      customerName: 'Ana López',
      customerPhone: '3834123456',
      lockType: 'PIN',
      lockCode: '1234',
      estimateAmount: 45000,
      promisedAt: '2026-12-18',
      powersOn: null,
      issues: [],
    });
  });

  it('keeps only valid patterns', () => {
    const pattern = (lockCode: string) =>
      parse({ lockType: 'PATTERN', lockCode }).lockCode;
    expect(pattern('1, 2, 5, 8')).toBe('1-2-5-8');
    expect(pattern('1-2-1-2')).toBeNull();
    expect(pattern('en L')).toBeNull();
  });

  it('turns malformed values into "not mentioned"', () => {
    const fields = parse({
      device: 'iPhone 13',
      powersOn: 'sí',
      lockType: 'HUELLA',
      estimateAmount: -5,
      promisedAt: '2026-02-31',
      issues: 'pantalla',
    });
    expect(fields).toMatchObject({
      powersOn: null,
      lockType: null,
      estimateAmount: null,
      promisedAt: null,
      issues: [],
    });
  });

  it.each([null, 'not json', '[]', '{}'])('rejects %s', (raw) => {
    expect(() => parseRepairIntake(raw)).toThrow(AiUnclearAudioError);
  });
});
