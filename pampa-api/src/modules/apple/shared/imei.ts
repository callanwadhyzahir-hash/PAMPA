/** Keeps digits only: scanners and copy/paste often add spaces or dashes. */
export function normalizeImei(value: string): string {
  return value.replace(/\D/g, '');
}

/**
 * A valid IMEI has 15 digits and its last digit is a Luhn check digit.
 * Catches most typos before a unit is stored with the wrong identity.
 */
export function isValidImei(value: string): boolean {
  const digits = normalizeImei(value);
  if (!/^\d{15}$/.test(digits)) return false;
  let sum = 0;
  for (let index = 0; index < 15; index += 1) {
    let digit = Number(digits[14 - index]);
    if (index % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}
