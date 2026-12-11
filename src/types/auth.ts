export type BusinessVertical = "GENERAL" | "APPLE" | "ANDROID";

/** Phone shops (Apple or Android) share devices, repairs and trade-ins. */
export function isPhoneVertical(vertical: BusinessVertical | undefined | null): boolean {
  return vertical === "APPLE" || vertical === "ANDROID";
}

export interface AppleBusinessProfile {
  activity: "SALES" | "SALES_AND_REPAIR";
  salesChannel: "RETAIL" | "RETAIL_AND_WHOLESALE" | "WHOLESALE";
  acceptsTradeIns: boolean;
  priceCurrency: "ARS" | "USD" | "BOTH";
}

export interface AuthUser {
  id: string;
  companyId: string;
  branchId: string | null;
  firstName: string;
  lastName: string;
  email: string;
  company: {
    id: string;
    name: string;
    businessVertical: BusinessVertical;
    businessProfile: AppleBusinessProfile | null;
  };
  roles: string[];
  permissions: string[];
  isPlatformAdmin: boolean;
}

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  timestamp: string;
  data: T;
}
