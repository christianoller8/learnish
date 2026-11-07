import { addDays, formatShortDate } from '../../lib/utils/dates.js';
import { formatNumber } from '../../lib/utils/format.js';

/** Pure helpers of the weekly challenges history in Logros (MEJORAS R20). */

const short = (key) => formatShortDate(key).replace(/^\p{L}+,\s/u, '');

/** "26 oct – 1 nov" for a week that starts on `weekStart` (a Monday). */
export function weekRangeLabel(weekStart) {
  return `${short(weekStart)} – ${short(addDays(weekStart, 6))}`;
}

/**
 * One row per past week: a dot per challenge (filled when done), the count and the XP earned.
 * @param {{ weekStart: string, completed: number, total: number, xp: number }[]} items  newest first
 */
export function historyView(items) {
  return items.map((w) => ({
    key: w.weekStart,
    label: weekRangeLabel(w.weekStart),
    dots: Array.from({ length: w.total }, (_, i) => i < w.completed),
    countText: `${w.completed} de ${w.total}`,
    xp: w.xp,
    perfect: w.total > 0 && w.completed === w.total,
  }));
}

/** One sentence for the whole history. */
export function historySummary(items) {
  if (!items.length) return null;
  const completed = items.reduce((n, w) => n + w.completed, 0);
  const total = items.reduce((n, w) => n + w.total, 0);
  const xp = items.reduce((n, w) => n + w.xp, 0);
  return { completed, total, xp, text: `${completed} de ${total} retos superados · ${formatNumber(xp)} XP` };
}
