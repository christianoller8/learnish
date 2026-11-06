/**
 * Port BadgeRepository (adapters.badges).
 * Unlocked badges.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} BadgeRepository
 * @property {Function} listUnlocked `listUnlocked(): {badgeId: string, unlockedAt: number}[]`
 * @property {Function} unlock `unlock(badgeId: string, at: number, context: object): boolean` - false if it was already unlocked
 */

/** Method names every implementation of BadgeRepository must provide. */
export const badgeRepositoryMethods = ["listUnlocked","unlock"];
