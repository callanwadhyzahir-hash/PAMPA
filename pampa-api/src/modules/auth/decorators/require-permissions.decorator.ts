import { SetMetadata } from '@nestjs/common';

export const REQUIRED_PERMISSIONS_KEY = 'requiredPermissions';

export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, [...new Set(permissions)]);

export const ANY_PERMISSIONS_KEY = 'anyPermissions';

/** Passes when the user holds at least one of the listed permissions. */
export const RequireAnyPermission = (...permissions: string[]) =>
  SetMetadata(ANY_PERMISSIONS_KEY, [...new Set(permissions)]);
