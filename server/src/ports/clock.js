/**
 * Port Clock (adapters.clock).
 * Time source. The only way services read the time.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} Clock
 * @property {Function} now `now(): number` - epoch ms
 * @property {Function} today `today(): DayKey` - 'YYYY-MM-DD', local date
 */

/** Method names every implementation of Clock must provide. */
export const clockMethods = ["now","today"];
