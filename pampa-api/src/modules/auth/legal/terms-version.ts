/**
 * Version of the Terms & Conditions and Privacy Policy published at
 * pampa-erp.com/terminos. Bump together with the frontend's
 * `src/lib/legal.ts` whenever the legal texts change materially.
 */
export const CURRENT_TERMS_VERSION = '2026-12-09';

/**
 * Versions a registration may still send. The previous one stays accepted
 * so sign-ups don't fail while the API and the frontend deploy at different
 * times; the stored version says exactly which text the user accepted.
 */
export const ACCEPTED_TERMS_VERSIONS = [CURRENT_TERMS_VERSION, '2026-12-08', '2026-12-03'];
