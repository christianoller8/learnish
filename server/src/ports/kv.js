/**
 * Port AppKvRepository (adapters.kv).
 * Loose flags.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} AppKvRepository
 * @property {Function} get `get(key: string): string | null`
 * @property {Function} set `set(key: string, value: string): void`
 */

/** Method names every implementation of AppKvRepository must provide. */
export const appKvRepositoryMethods = ["get","set"];
