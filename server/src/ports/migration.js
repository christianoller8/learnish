/**
 * Port MigrationRepository (adapters.migration).
 * Records of the one-time import from v1.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} MigrationRepository
 * @property {Function} getImport `getImport(sourceKey: string): LegacyImportRecord | null`
 * @property {Function} saveImport `saveImport(r: LegacyImportRecord): void`
 */

/** Method names every implementation of MigrationRepository must provide. */
export const migrationRepositoryMethods = ["getImport","saveImport"];
