// Study streak (ARCHITECTURE §6.7). A study day has XP > 0 (or was imported from v1).
import { addDays, daysBetween } from './dates.js';

function cleanDays(studyDays, today) {
  return [...new Set(studyDays)].filter((day) => day <= today).sort();
}

/** Consecutive study days ending today, or yesterday when today has no study yet. Future days are ignored. */
export function currentStreak(studyDays, today) {
  const days = new Set(cleanDays(studyDays, today));
  let cursor = days.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/** Longest run of consecutive study days. */
export function longestStreak(studyDays) {
  const days = [...new Set(studyDays)].sort();
  let best = 0;
  let run = 0;
  days.forEach((day, i) => {
    run = i > 0 && daysBetween(days[i - 1], day) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

/**
 * @param {string[]} studyDays days that count as studied, today included if it already counts
 * @param {string} today
 * @param {{ xpTodayBefore: number, xpTodayAfter: number }} [change] XP of today before and after the current operation
 */
export function streakInfo(studyDays, today, { xpTodayBefore = 0, xpTodayAfter = 0 } = {}) {
  return {
    current: currentStreak(studyDays, today),
    longest: longestStreak(cleanDays(studyDays, today)),
    extendedToday: xpTodayBefore <= 0 && xpTodayAfter > 0,
    studiedToday: studyDays.includes(today),
  };
}
