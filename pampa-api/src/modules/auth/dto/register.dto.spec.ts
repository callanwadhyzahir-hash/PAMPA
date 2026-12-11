import 'reflect-metadata';

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CURRENT_TERMS_VERSION } from '../legal/terms-version';
import { RegisterDto } from './register.dto';

const base = {
  firstName: 'Ana',
  lastName: 'Perez',
  companyName: 'iStore Norte',
  taxId: '20-30405060-7',
  email: 'ana@example.com',
  password: 'Str0ngPassword123',
  acceptedTermsVersion: CURRENT_TERMS_VERSION,
};

const errorsOf = async (input: object) =>
  (await validate(plainToInstance(RegisterDto, input))).map((e) => e.property);

describe('RegisterDto business profile', () => {
  it('accepts a registration without vertical (older clients)', async () => {
    expect(await errorsOf(base)).toEqual([]);
  });

  it('requires the profile for the APPLE vertical', async () => {
    expect(await errorsOf({ ...base, businessVertical: 'APPLE' })).toContain(
      'businessProfile',
    );
  });

  it('accepts a complete APPLE profile', async () => {
    expect(
      await errorsOf({
        ...base,
        businessVertical: 'APPLE',
        businessProfile: {
          activity: 'SALES',
          salesChannel: 'WHOLESALE',
          acceptsTradeIns: false,
          priceCurrency: 'BOTH',
        },
      }),
    ).toEqual([]);
  });

  it('rejects unknown profile values', async () => {
    expect(
      await errorsOf({
        ...base,
        businessVertical: 'APPLE',
        businessProfile: {
          activity: 'REPAIR_ONLY',
          salesChannel: 'RETAIL',
          acceptsTradeIns: true,
          priceCurrency: 'ARS',
        },
      }),
    ).toContain('businessProfile');
  });

  it('accepts an ANDROID profile without activity or sales channel', async () => {
    expect(
      await errorsOf({
        ...base,
        businessVertical: 'ANDROID',
        businessProfile: { acceptsTradeIns: true, priceCurrency: 'ARS' },
      }),
    ).toEqual([]);
  });

  it('requires the profile for the ANDROID vertical', async () => {
    expect(await errorsOf({ ...base, businessVertical: 'ANDROID' })).toContain(
      'businessProfile',
    );
  });

  it('rejects unknown verticals', async () => {
    expect(await errorsOf({ ...base, businessVertical: 'FOOD' })).toContain(
      'businessVertical',
    );
  });
});
