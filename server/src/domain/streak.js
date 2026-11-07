// Study streak and streak protectors (ARCHITECTURE §6.7, MEJORAS R11). A study day has XP > 0 (or was imported from v1).
// A protected ("frozen") day is not a study day: it joins two runs without adding to the count.
import { addDays, daysBetween } from './dates.js';

/** Most protectors that can be kept at once. */
export const FREEZE_MAX = 2;
/** One protector is won every this many days of streak. */
export const FREEZE_EVERY = 7;

function cleanDays(days, today) {
  return [...new Set(days)].filter((day) => day <= today).sort();
}

/** Study days of the run of covered (studied or protected) days that ends at `end`. */
function studiedInRunEndingAt(studied, covered, end) {
  let cursor = end;
  let count = 0;
  while (covered.has(cursor)) {
    if (studied.has(cursor)) count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

/**
 * Study days of the streak that ends today (when today was studied) or yesterday (when it was studied or protected).
 * Protected days link runs but do not add. Future days are ignored.
 */
export function currentStreak(studyDays, today, frozenDays = []) {
  const studied = new Set(cleanDays(studyDays, today));
  const covered = new Set([...studied, ...cleanDays(frozenDays, today)]);
  return studiedInRunEndingAt(studied, covered, studied.has(today) ? today : addDays(today, -1));
}

/** Most study days in one run of covered days. */
export function longestStreak(studyDays, frozenDays = []) {
  const studied = new Set(studyDays);
  const days = [...new Set([...studied, ...frozenDays])].sort();
  let best = 0;
  let run = 0;
  days.forEach((day, i) => {
    const continues = i > 0 && daysBetween(days[i - 1], day) === 1;
    run = (continues ? run : 0) + (studied.has(day) ? 1 : 0);
    best = Math.max(best, run);
  });
  return best;
}

/**
 * @param {string[]} studyDays days that count as studied, today included if it already counts
 * @param {string} today
 * @param {{ xpTodayBefore?: number, xpTodayAfter?: number, frozen?: string[] }} [change] XP of today before and after the current operation, and the protected days
 */
export function streakInfo(studyDays, today, { xpTodayBefore = 0, xpTodayAfter = 0, frozen = [] } = {}) {
  const frozenDays = cleanDays(frozen, today);
  return {
    current: currentStreak(studyDays, today, frozenDays),
    longest: longestStreak(cleanDays(studyDays, today), frozenDays),
    extendedToday: xpTodayBefore <= 0 && xpTodayAfter > 0,
    studiedToday: studyDays.includes(today),
  };
}

/** A protector is won when today extends the streak to a multiple of 7 and fewer than 2 are saved. */
export function shouldEarnFreeze({ current, extendedToday, balance }) {
  return Boolean(extendedToday) && current > 0 && current % FREEZE_EVERY === 0 && balance < FREEZE_MAX;
}

/** Streak length at which the next protector is won, or null when the stock is full. */
export function nextFreezeAtStreak(current, balance) {
  if (balance >= FREEZE_MAX) return null;
  return (Math.floor(current / FREEZE_EVERY) + 1) * FREEZE_EVERY;
}

/**
 * Days without study that the saved protectors cover (all or none).
 * `last` is the last covered day before today; the gap is every day between it and yesterday. The gap is protected only
 * when it fits in the balance and the streak that ends at `last` has at least one study day.
 * @param {{ studied: string[], frozen: string[], today: string, balance: number }} input
 * @returns {string[]}
 */
export function planFreezes({ studied, frozen, today, balance }) {
  const yesterday = addDays(today, -1);
  const studiedSet = new Set(cleanDays(studied, yesterday));
  const covered = new Set([...studiedSet, ...cleanDays(frozen, yesterday)]);
  if (covered.size === 0) return [];
  const last = [...covered].sort().at(-1);
  if (last === yesterday) return [];
  const gap = Array.from({ length: daysBetween(last, yesterday) }, (_, i) => addDays(last, i + 1));
  if (gap.length > balance) return [];
  return studiedInRunEndingAt(studiedSet, covered, last) >= 1 ? gap : [];
}
