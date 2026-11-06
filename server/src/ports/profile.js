/**
 * Port ProfileRepository (adapters.profile).
 * The single user profile.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} ProfileRepository
 * @property {Function} get `get(): Profile` - creates the default row if missing
 * @property {Function} update `update(patch: Partial<Profile>, at: number): Profile` - Profile includes confetti and albumSeenAt (ARCHITECTURE §0.2)
 */

/** Method names every implementation of ProfileRepository must provide. */
export const profileRepositoryMethods = ["get","update"];
