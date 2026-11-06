/**
 * Port StudyDayRepository (adapters.studyDays).
 * Per-day activity totals.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} StudyDayRepository
 * @property {Function} addToDay `addToDay(day: DayKey, delta: {xp?: number, firstScore?: number, firstMax?: number, reviews?: number, activities?: number, tasksCompleted?: number, vocabReviews?: number, minutes?: number}): void` - upsert adding
 * @property {Function} get `get(day: DayKey): StudyDay | null`
 * @property {Function} listRange `listRange(fromDay: DayKey, toDay: DayKey): StudyDay[]` - only days with a row, ascending
 * @property {Function} listStudiedDays `listStudiedDays(): DayKey[]` - xp > 0 or legacy = 1, ascending
 * @property {Function} setGoalMet `setGoalMet(day: DayKey): boolean` - true if it changed
 * @property {Function} countGoalMetDays `countGoalMetDays(): number`
 * @property {Function} markLegacyDays `markLegacyDays(days: DayKey[]): number` - creates or marks legacy = 1; returns how many days are new
 */

/** Method names every implementation of StudyDayRepository must provide. */
export const studyDayRepositoryMethods = ["addToDay","get","listRange","listStudiedDays","setGoalMet","countGoalMetDays","markLegacyDays"];
