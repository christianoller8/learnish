// Public entry points of the SQLite adapters (ARCHITECTURE §3.1).
import { createContentRepository } from './repositories/content.js';
import { createKvRepository, createUnitOfWork } from './repositories/kv.js';

export { openDatabase } from './driver.js';
export { migrate, hasPendingMigrations, latestMigrationVersion, schemaVersion } from './migrate.js';
export { backupDatabase } from './backup.js';

/**
 * Builds every synchronous repository over an open database.
 * @param {import('./driver.js').Db} db
 * @param {{ clock: import('../../ports/clock.js').Clock }} options
 * @returns {import('../../types.js').Adapters}
 */
export function createSqliteAdapters(db, { clock }) {
  void clock;
  return {
    uow: createUnitOfWork(db),
    kv: createKvRepository(db),
    content: createContentRepository(db),
  };
}
