import { daysBetween } from '../utils/dates.js';

export const FREEZE_SEEN_KEY = 'learnish.freeze.seenDay';

/** A protector spent longer ago than this is not news any more. */
const FRESH_DAYS = 2;

/**
 * Whether to tell the user that a streak protector saved a day ("Ayer no estudiaste…", MEJORAS R11):
 * the last spent day is recent and differs from the last one already announced.
 * @param {{ lastUsedDay: string|null|undefined, seenDay: string|null, today: string }} input  day keys
 */
export function shouldAnnounceFreeze({ lastUsedDay, seenDay, today }) {
  if (!lastUsedDay) return false;
  if (lastUsedDay === seenDay) return false;
  return daysBetween(lastUsedDay, today) <= FRESH_DAYS;
}
