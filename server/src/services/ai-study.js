// AiStudyService: explanations of mistakes, generated exercises and Speaking feedback (MEJORAS R10, R18, R19).
// CONTRACTS registers the shape; SRV-AI fills each method in. Until then every method answers 404.
import { notFound } from './common.js';

const COMING_SOON = 'Esta función está en camino.';

/**
 * @param {{ adapters: object, clock: object, ai: object, gamification: object, config: object }} deps
 */
// eslint-disable-next-line no-unused-vars -- the dependencies are part of the contract SRV-AI implements
export function createAiStudyService({ adapters, clock, ai, gamification, config }) {
  const comingSoon = () => {
    throw notFound(COMING_SOON);
  };

  return {
    /** R10: explains why an attempt was wrong. */
    explain: comingSoon,
    /** R18: asks Claude for a new exercise and stores it. */
    generate: comingSoon,
    listGenerated: comingSoon,
    updateGenerated: comingSoon,
    removeGenerated: comingSoon,
    /** R19: stores the transcript of a recording. */
    saveTranscript: comingSoon,
    requestSpeakingFeedback: comingSoon,
    listSpeakingFeedback: comingSoon,
  };
}
