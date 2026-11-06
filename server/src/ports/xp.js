/**
 * Port XpRepository (adapters.xp).
 * XP ledger.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} XpRepository
 * @property {Function} insert `insert(e: NewXpEvent): boolean` - false if idempotencyKey already exists
 * @property {Function} total `total(): number`
 * @property {Function} totalForDay `totalForDay(day: DayKey): number`
 * @property {Function} listRecent `listRecent(limit: number): XpEvent[]`
 */

/** Method names every implementation of XpRepository must provide. */
export const xpRepositoryMethods = ["insert","total","totalForDay","listRecent"];
