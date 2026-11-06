// Composition of the services (factories receive their dependencies; no singletons).
import { createGamificationService } from './gamification.js';
import { createPracticeService } from './practice.js';
import { createReviewService } from './review.js';

/**
 * @param {{ adapters: object, clock: object, storage: object, errorLog: object, ai: object, config: object, contentReport?: object }} deps
 */
export function createServices(deps) {
  const { adapters, clock } = deps;
  const gamification = createGamificationService({ adapters, clock });
  const practice = createPracticeService({ adapters, clock, gamification });
  const review = createReviewService({ adapters, clock, gamification });
  return { gamification, practice, review };
}
