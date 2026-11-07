// Public entry points of the SQLite adapters (ARCHITECTURE §3.1).
import { plainCipher } from './cipher.js';
import { createAiUsageRepository } from './repositories/ai-usage.js';
import { createAttemptRepository } from './repositories/attempts.js';
import { createChallengeRepository } from './repositories/challenges.js';
import { createContentRepository } from './repositories/content.js';
import { createExamRepository, createMigrationRepository } from './repositories/exams.js';
import { createBadgeRepository, createStudyDayRepository, createXpRepository } from './repositories/gamification.js';
import { createGeneratedRepository } from './repositories/generated.js';
import { createKvRepository, createUnitOfWork } from './repositories/kv.js';
import { createProfileRepository, createSecretRepository } from './repositories/profile.js';
import { createFlagRepository, createPlanRepository, createTheoryProgressRepository } from './repositories/small.js';
import { createSpeakingRepository } from './repositories/speaking.js';
import { createSrsRepository } from './repositories/srs.js';
import { createStreakFreezeRepository } from './repositories/streak-freezes.js';
import { createWritingRepository } from './repositories/writing.js';

export { openDatabase } from './driver.js';
export { plainCipher } from './cipher.js';
export { migrate, hasPendingMigrations, latestMigrationVersion, schemaVersion } from './migrate.js';
export { backupDatabase } from './backup.js';
export { extensionForMime } from './repositories/speaking.js';

/**
 * Builds every synchronous repository over an open database.
 *
 * `DomainError` is optional: pass the class used by the HTTP layer so that errors thrown by the
 * repositories (`STALE_DRAFT`, `NOT_FOUND`) are instances of it. Without it, the adapters' own class
 * with the same `code` / `message` / `details` fields is used.
 * @param {import('./driver.js').Db} db
 * `cipher` seals the API key at rest; it defaults to `plainCipher` (see cipher.js).
 * @param {{ clock: import('../../ports/clock.js').Clock, DomainError?: new (code: string, message: string, details?: object) => Error, cipher?: import('../../types.js').SecretCipher, warn?: (message: string) => void }} options
 * @returns {import('../../types.js').Adapters}
 */
export function createSqliteAdapters(db, { clock, DomainError, cipher = plainCipher, warn }) {
  const errors = DomainError ? { DomainError } : {};
  return {
    uow: createUnitOfWork(db),
    kv: createKvRepository(db),
    content: createContentRepository(db),
    profile: createProfileRepository(db, { clock }),
    secrets: createSecretRepository(db, { cipher, ...(warn ? { warn } : {}) }),
    attempts: createAttemptRepository(db),
    theory: createTheoryProgressRepository(db),
    studyDays: createStudyDayRepository(db),
    xp: createXpRepository(db),
    badges: createBadgeRepository(db),
    srs: createSrsRepository(db),
    plans: createPlanRepository(db),
    writing: createWritingRepository(db, { clock, ...errors }),
    speaking: createSpeakingRepository(db),
    exams: createExamRepository(db, errors),
    migration: createMigrationRepository(db),
    flags: createFlagRepository(db),
    streakFreezes: createStreakFreezeRepository(db),
    challenges: createChallengeRepository(db),
    aiUsage: createAiUsageRepository(db),
    generated: createGeneratedRepository(db),
  };
}
