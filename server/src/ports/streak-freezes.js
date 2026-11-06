/**
 * Port StreakFreezeRepository (adapters.streakFreezes).
 * Streak protectors: one `earned` row per day they were won, one `used` row per uncovered day (MEJORAS §2.3).
 *
 * @typedef {object} StreakFreezeRepository
 * @property {Function} listEarnedDays `listEarnedDays(): DayKey[]` - ascending
 * @property {Function} listUsedDays `listUsedDays(): DayKey[]` - ascending
 * @property {Function} balance `balance(): number` - earned minus used, never below 0
 * @property {Function} earn `earn(day: DayKey, at: number): boolean` - false if one was already earned that day
 * @property {Function} use `use(days: DayKey[], at: number): number` - how many days were inserted (days already used are skipped)
 */

/** Method names every implementation of StreakFreezeRepository must provide. */
export const streakFreezeRepositoryMethods = ["listEarnedDays","listUsedDays","balance","earn","use"];
