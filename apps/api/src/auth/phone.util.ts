/** Last 10 digits of a phone number (handles +91, spaces, dashes). Returns '' if there are fewer than 10 digits. */
export function normalizePhone(phone?: string | null): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
}
