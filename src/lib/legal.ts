/**
 * Single source of truth for PAMPA's legal identity and the version of the
 * published legal texts (/terminos, /privacidad, /arrepentimiento).
 *
 * Fill holder* once the business is registered with ARCA; while they are
 * null the texts refer to "el titular de PAMPA" without showing placeholders.
 *
 * Bump `termsVersion` (and pampa-api's CURRENT_TERMS_VERSION) whenever the
 * texts change materially: registration records which version was accepted.
 */
export const LEGAL = {
  termsVersion: "2026-12-09",
  lastUpdated: "9 de diciembre de 2026",
  /** Nombre y apellido o razón social del titular. */
  holderName: "Wadhy Zahir Callan" as string | null,
  /** CUIT del titular, formato 20-12345678-9. */
  holderTaxId: null as string | null,
  /** Domicilio legal, p. ej. "Calle 123, San Fernando del Valle de Catamarca". */
  holderAddress: null as string | null,
  jurisdiction: "la Provincia de Catamarca",
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "pampaerp@gmail.com",
};

/** "Juan Pérez, CUIT 20-…, con domicilio en …" or a neutral fallback. */
export function legalHolder(): string {
  if (!LEGAL.holderName) return "el titular del servicio PAMPA";
  const parts = [LEGAL.holderName];
  if (LEGAL.holderTaxId) parts.push(`CUIT ${LEGAL.holderTaxId}`);
  if (LEGAL.holderAddress) parts.push(`con domicilio en ${LEGAL.holderAddress}`);
  return parts.join(", ");
}
