// Composition of the services (factories receive their dependencies; no singletons).
import { createExamService } from './exam.js';
import { createGamificationService } from './gamification.js';
import { createPlanService } from './plan.js';
import { createPracticeService } from './practice.js';
import { createProgressService } from './progress.js';
import { createReviewService } from './review.js';
import { createSpeakingService } from './speaking.js';
import { createWritingService } from './writing.js';

/**
 * @param {{ adapters: object, clock: object, storage: object, errorLog: object, ai: object, config: object, contentReport?: object }} deps
 */
export function createServices(deps) {
  const { adapters, clock, storage, ai } = deps;
  const gamification = createGamificationService({ adapters, clock });
  const practice = createPracticeService({ adapters, clock, gamification });
  const review = createReviewService({ adapters, clock, gamification });
  const progress = createProgressService({ adapters, clock });
  const plan = createPlanService({ adapters, clock, review, progress, gamification });
  const writing = createWritingService({ adapters, clock, ai, gamification });
  const speaking = createSpeakingService({ adapters, clock, storage, gamification });
  const exam = createExamService({ adapters, clock, gamification, writingService: writing });
  return { gamification, practice, review, progress, plan, writing, speaking, exam };
}
