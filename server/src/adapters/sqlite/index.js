// Public entry points of the SQLite adapters (ARCHITECTURE §3.1).
import { createAttemptRepository } from './repositories/attempts.js';
import { createContentRepository } from './repositories/content.js';
import { createBadgeRepository, createStudyDayRepository, createXpRepository } from './repositories/gamification.js';
import { createKvRepository, createUnitOfWork } from './repositories/kv.js';
import { createProfileRepository, createSecretRepository } from './repositories/profile.js';
import { createFlagRepository, createPlanRepository, createTheoryProgressRepository } from './repositories/small.js';
import { createSrsRepository } from './repositories/srs.js';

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
  return {
    uow: createUnitOfWork(db),
    kv: createKvRepository(db),
    content: createContentRepository(db),
    profile: createProfileRepository(db, { clock }),
    secrets: createSecretRepository(db),
    attempts: createAttemptRepository(db),
    theory: createTheoryProgressRepository(db),
    studyDays: createStudyDayRepository(db),
    xp: createXpRepository(db),
    badges: createBadgeRepository(db),
    srs: createSrsRepository(db),
    plans: createPlanRepository(db),
    flags: createFlagRepository(db),
  };
}
