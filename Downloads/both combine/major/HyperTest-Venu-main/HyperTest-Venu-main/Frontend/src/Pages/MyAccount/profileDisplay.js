// The product uses Indian mobile registration. Preserve explicit international
// prefixes; only infer +91 for a complete ten-digit Indian mobile number.
export function formatProfilePhone(value) {
  const raw = String(value || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (!digits) return raw;
  const indian = /^[6-9]\d{9}$/.test(digits) ? digits
    : /^91[6-9]\d{9}$/.test(digits) ? digits.slice(2) : null;
  if (indian && (!raw.startsWith('+') || digits.startsWith('91'))) return `+91 ${indian.slice(0, 5)} ${indian.slice(5)}`;
  if (raw.startsWith('00')) return `+${digits.slice(2)}`;
  if (raw.startsWith('+')) return `+${digits}`;
  return raw; // Never guess a country for incomplete or unrecognized values.
}
