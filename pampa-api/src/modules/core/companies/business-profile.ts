import { BadRequestException } from '@nestjs/common';

/**
 * Business vertical a company picks at sign-up. GENERAL keeps the standard
 * PAMPA experience; APPLE (iPhone/Apple resellers and repair shops) and
 * ANDROID (Android repair shops that also sell phones and accessories) unlock
 * the vertical-specific setup the onboarding answers below describe.
 */
export const BUSINESS_VERTICALS = ['GENERAL', 'APPLE', 'ANDROID'] as const;
/** Verticals whose onboarding answers are stored as a business profile. */
export const PHONE_VERTICALS = ['APPLE', 'ANDROID'] as const;
export type BusinessVertical = (typeof BUSINESS_VERTICALS)[number];

export const APPLE_ACTIVITIES = ['SALES', 'SALES_AND_REPAIR'] as const;
export const SALES_CHANNELS = [
  'RETAIL',
  'RETAIL_AND_WHOLESALE',
  'WHOLESALE',
] as const;
export const PRICE_CURRENCIES = ['ARS', 'USD', 'BOTH'] as const;

export interface AppleBusinessProfile {
  activity: (typeof APPLE_ACTIVITIES)[number];
  salesChannel: (typeof SALES_CHANNELS)[number];
  acceptsTradeIns: boolean;
  priceCurrency: (typeof PRICE_CURRENCIES)[number];
}

export type BusinessProfile = AppleBusinessProfile | null;

export function isPhoneVertical(vertical: string | undefined): boolean {
  return (PHONE_VERTICALS as readonly string[]).includes(vertical ?? '');
}

/**
 * Android shops always repair and sell to the public: the onboarding no longer
 * asks for it, so the stored profile is completed here.
 */
export function normalizeBusinessProfile(
  vertical: string | undefined,
  profile: Partial<AppleBusinessProfile> | undefined,
): AppleBusinessProfile | null {
  if (!isPhoneVertical(vertical) || !profile) return null;
  const android = vertical === 'ANDROID';
  if (!android && (!profile.activity || !profile.salesChannel)) {
    throw new BadRequestException('Completá las preguntas sobre tu negocio.');
  }
  return {
    activity: android ? 'SALES_AND_REPAIR' : profile.activity!,
    salesChannel: android ? 'RETAIL' : profile.salesChannel!,
    acceptsTradeIns: profile.acceptsTradeIns!,
    priceCurrency: profile.priceCurrency!,
  };
}
