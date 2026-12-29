export const MIN_PASSWORD = 8;

export const normalizeEmail = (raw: string) => raw.trim().toLowerCase();

/** Kenyan mobile numbers in any common form (07.., 7.., 2547.., +254 7..) as 07XXXXXXXX; null if it isn't one. */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  const local = digits.startsWith('254') ? digits.slice(3) : digits.replace(/^0/, '');
  return /^[17]\d{8}$/.test(local) ? `0${local}` : null;
}
