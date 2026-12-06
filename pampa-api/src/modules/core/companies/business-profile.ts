/**
 * Business vertical a company picks at sign-up. GENERAL keeps the standard
 * PAMPA experience; APPLE (iPhone/Apple resellers and repair shops) unlocks
 * the vertical-specific setup the onboarding answers below describe.
 */
export const BUSINESS_VERTICALS = ['GENERAL', 'APPLE'] as const;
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
