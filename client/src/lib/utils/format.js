/** es-ES formatting (DESIGN.md §2.3): four digits without separator, "12.400", "72 %", "3,1". */

const NBSP = ' ';
const numberFmt = new Intl.NumberFormat('es-ES', { useGrouping: 'min2', maximumFractionDigits: 0 });

/**
 * @param {number|null|undefined} value
 */
export function formatNumber(value) {
  if (value == null || Number.isNaN(value)) return '—';
  return numberFmt.format(value);
}

/**
 * @param {number|null|undefined} value
 * @param {number} [digits]
 */
export function formatDecimal(value, digits = 1) {
  if (value == null || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat('es-ES', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

/**
 * @param {number|null|undefined} percent  0 to 100
 */
export function formatPercent(percent) {
  if (percent == null || Number.isNaN(percent)) return '—';
  return `${formatNumber(Math.round(percent))}${NBSP}%`;
}

/**
 * "25 min", "2 h", "3 h 30 min".
 * @param {number} minutes
 */
export function formatMinutes(minutes) {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/**
 * Timer text: "m:ss" or "h:mm:ss".
 * @param {number} seconds
 */
export function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = s < 10 ? `0${s}` : `${s}`;
  if (h > 0) return `${h}:${m < 10 ? `0${m}` : m}:${ss}`;
  return `${m}:${ss}`;
}

/**
 * "+40 XP".
 * @param {number} amount
 */
export function formatXp(amount) {
  return `${amount < 0 ? '-' : '+'}${formatNumber(Math.abs(amount))} XP`;
}

/**
 * Three-digit sticker number: 2 -> "002".
 * @param {number} n
 */
export function formatStickerNumber(n) {
  return String(n).padStart(3, '0');
}

/**
 * "ahora mismo", "hace 5 s", "hace 2 min", "hace 2 h".
 * @param {number} elapsedMs
 */
export function formatAgo(elapsedMs) {
  const s = Math.max(0, Math.floor(elapsedMs / 1000));
  if (s < 5) return 'ahora mismo';
  if (s < 60) return `hace ${s} s`;
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  return `hace ${Math.floor(s / 3600)} h`;
}
