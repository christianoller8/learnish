/**
 * Port UnitOfWork (adapters.uow).
 * Transactions. Nestable; rolls back and rethrows when fn throws.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} UnitOfWork
 * @property {Function} transaction `transaction<T>(fn: () => T): T`
 */

/** Method names every implementation of UnitOfWork must provide. */
export const unitOfWorkMethods = ["transaction"];
