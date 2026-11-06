/**
 * Port FlagRepository (adapters.flags).
 * "I think this key is wrong" reports.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} FlagRepository
 * @property {Function} create `create(f: {taskId: string, questionId: string | null, response: string | null, note: string, at: number}): number`
 * @property {Function} list `list(limit: number): FlagRecord[]`
 */

/** Method names every implementation of FlagRepository must provide. */
export const flagRepositoryMethods = ["create","list"];
