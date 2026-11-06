/**
 * Safe in-app target from a `return` query parameter: only absolute app paths ("/theory/x"), never
 * protocol-relative URLs or anything with a scheme. Falls back to `fallback`.
 * @param {string|null|undefined} value
 * @param {string} fallback
 */
export function safeReturn(value, fallback) {
  if (typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') && !/^\/[a-z]+:/i.test(value)) return value;
  return fallback;
}
