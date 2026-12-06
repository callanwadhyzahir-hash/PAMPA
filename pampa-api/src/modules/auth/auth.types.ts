import type {
  BusinessProfile,
  BusinessVertical,
} from '../core/companies/business-profile';
import type { SecurityContext } from './types/security-context';

export interface AuthenticatedUser {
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
    businessProfile: BusinessProfile;
  };
  roles: string[];
  permissions: string[];
  isPlatformAdmin: boolean;
}

export interface AccessTokenPayload {
  sub: string;
  companyId: string;
  sessionId: string;
  tokenVersion: number;
}

export type { SecurityContext };
