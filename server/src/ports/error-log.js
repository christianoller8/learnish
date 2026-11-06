/**
 * Port ClientErrorLog (adapters.errorLog).
 * Client error log file (async); rotates at 1 MB, keeps 3 files.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} ClientErrorLog
 * @property {Function} append `append(entry: {message: string, stack?: string, route?: string, at: number}): Promise<void>`
 */

/** Method names every implementation of ClientErrorLog must provide. */
export const clientErrorLogMethods = ["append"];
