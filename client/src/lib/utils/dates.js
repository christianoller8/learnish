/**
 * Calendar-day helpers. A "day key" is a local `YYYY-MM-DD` string; the server and the client agree
 * on local days (same PC). Arithmetic goes through UTC day numbers so DST never shifts a result.
 */

const pad2 = (n) => (n < 10 ? `0${n}` : `${n}`);

/** @typedef {string} DayKey */

/**
 * Local day key for a date.
 * @param {Date} [date]
 * @returns {DayKey}
 */
export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Strict check: right shape and a real calendar date.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidDayKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function dayNumber(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

/**
 * Signed whole days from `from` to `to`.
 * @param {DayKey} from
 * @param {DayKey} to
 */
export function daysBetween(from, to) {
  return dayNumber(to) - dayNumber(from);
}

/**
 * @param {DayKey} key
 * @param {number} delta
 * @returns {DayKey}
 */
export function addDays(key, delta) {
  const date = new Date((dayNumber(key) + delta) * 86400000);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/**
 * Milliseconds until the next local midnight.
 * @param {Date} [now]
 */
export function msUntilMidnight(now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return next.getTime() - now.getTime();
}

function toLocalDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

const longFmt = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const longYearFmt = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });

/**
 * "jueves, 5 de noviembre" (with `year`: "sábado, 13 de marzo de 2027").
 * @param {DayKey} key
 * @param {{ year?: boolean }} [options]
 */
export function formatLongDate(key, { year = false } = {}) {
  if (!isValidDayKey(key)) return '';
  const date = toLocalDate(key);
  const text = (year ? longYearFmt : longFmt).format(date);
  // Intl omits the comma after the weekday in some ICU builds; DESIGN.md wants it.
  return text.replace(/^(\p{L}+)\s(?=\d)/u, '$1, ');
}

/**
 * "lun, 2 nov".
 * @param {DayKey} key
 */
export function formatShortDate(key) {
  if (!isValidDayKey(key)) return '';
  return shortFmt.format(toLocalDate(key)).replace('.', '').replace(/^(\p{L}+)\s(?=\d)/u, '$1, ');
}

const LETTERS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

/**
 * Spanish weekday initial: L M X J V S D.
 * @param {DayKey} key
 */
export function weekdayLetter(key) {
  return LETTERS[toLocalDate(key).getDay()];
}
