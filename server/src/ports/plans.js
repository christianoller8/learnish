/**
 * Port PlanRepository (adapters.plans).
 * Daily plans.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} PlanRepository
 * @property {Function} get `get(day: DayKey): StoredPlan | null`
 * @property {Function} save `save(plan: StoredPlan): void` - upsert by day
 */

/** Method names every implementation of PlanRepository must provide. */
export const planRepositoryMethods = ["get","save"];
