/**
 * Port TheoryProgressRepository (adapters.theory).
 * Theory pages the user has read.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} TheoryProgressRepository
 * @property {Function} markRead `markRead(topicId: string, at: number): boolean` - false if it was already read
 * @property {Function} listRead `listRead(): {topicId: string, readAt: number}[]`
 */

/** Method names every implementation of TheoryProgressRepository must provide. */
export const theoryProgressRepositoryMethods = ["markRead","listRead"];
