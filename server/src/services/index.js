// Composition of the services (factories receive their dependencies; no singletons).
import { createAiStudyService } from './ai-study.js';
import { createChallengeService } from './challenges.js';
import { createContentService } from './content.js';
import { createExamService } from './exam.js';
import { createGamificationService } from './gamification.js';
import { createPlanService } from './plan.js';
import { createPracticeService } from './practice.js';
import { createProfileService, createSettingsService } from './profile.js';
import { createProgressService } from './progress.js';
import { createWeeklyService } from './weekly.js';
import { createReviewService } from './review.js';
import { createSearchService } from './search.js';
import { createSpeakingService } from './speaking.js';
import { createClientErrorService, createHealthService, createMigrationService } from './system.js';
import { createWritingService } from './writing.js';

/**
 * @param {{ adapters: object, clock: object, storage: object, errorLog: object, ai: object,
 *   config: { aiModel: string, version: string, sqliteDriver: string, aiFake?: boolean, aiModels?: object, aiLimits?: object }, contentReport?: { ok: boolean, errorCount: number }, log?: { warn: (m: string) => void, error: (m: string) => void } }} deps
 */
export function createServices(deps) {
  const { adapters, clock, storage, errorLog, ai, config, contentReport, log } = deps;
  const progressCore = createProgressService({ adapters, clock });
  const challenges = createChallengeService({ adapters, clock, progress: progressCore });
  const gamification = createGamificationService({ adapters, clock, challenges });
  // The weekly summary needs the album, which GamificationService builds; the rest of ProgressService does not.
  const progress = { ...progressCore, ...createWeeklyService({ adapters, clock, gamification }) };
  const practice = createPracticeService({ adapters, clock, gamification });
  const review = createReviewService({ adapters, clock, gamification });
  const plan = createPlanService({ adapters, clock, review, progress, gamification });
  const writing = createWritingService({ adapters, clock, ai, gamification });
  const speaking = createSpeakingService({ adapters, clock, storage, gamification });
  const exam = createExamService({ adapters, clock, gamification, writingService: writing });
  const content = createContentService({ adapters, clock, gamification });
  const search = createSearchService({ adapters });
  const profile = createProfileService({ adapters, clock });
  const settings = createSettingsService({ adapters, clock, ai, config });
  const health = createHealthService({ adapters, clock, config, contentReport });
  const migration = createMigrationService({ adapters, clock, gamification });
  const clientErrors = createClientErrorService({ clock, errorLog });
  const aiStudy = createAiStudyService({ adapters, clock, ai, gamification, config, ...(log ? { log } : {}) });
  return { gamification, challenges, practice, review, progress, plan, writing, speaking, exam, content, search, profile, settings, health, migration, clientErrors, aiStudy };
}
