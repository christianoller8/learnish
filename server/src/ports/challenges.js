/**
 * Port ChallengeRepository (adapters.challenges).
 * Weekly challenges and the activity counters their progress is computed from (MEJORAS §2.3).
 *
 * @typedef {object} ChallengeRepository
 * @property {Function} getWeek `getWeek(weekStart: DayKey): WeeklyChallengeRecord[]` - ordered by slot
 * @property {Function} createWeek `createWeek(weekStart: DayKey, items: {slot: 1|2|3, kind: string, target: number, params: object, xp: number}[], at: number): boolean` - false when the week already existed; never overwrites
 * @property {Function} complete `complete(weekStart: DayKey, slot: 1|2|3, at: number): boolean` - false when missing or already completed
 * @property {Function} listWeeks `listWeeks(limit: number): {weekStart: DayKey, total: number, completed: number, xp: number}[]` - newest first; `xp` adds up the completed challenges
 * @property {Function} weekActivity `weekActivity(fromDay: DayKey, toDay: DayKey): WeekActivity` - both days included
 */

/** Method names every implementation of ChallengeRepository must provide. */
export const challengeRepositoryMethods = ["getWeek","createWeek","complete","listWeeks","weekActivity"];
