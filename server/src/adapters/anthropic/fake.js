// Simulated Claude client for end-to-end tests (`LEARNISH_AI_FAKE=1`, MEJORAS §2.7): it never reaches the network.
// Writing answers with a fixed sample feedback; every other feature answers AI_UNAVAILABLE.
import { AI_MODELS } from '../../config.js';
import { AiError as DefaultAiError } from '../errors.js';

/** Sample Writing feedback; it satisfies FEEDBACK_SCHEMA. */
export const SAMPLE_FEEDBACK = Object.freeze({
  scores: {
    content: { score: 4, justificationEs: 'Trata todos los puntos.' },
    communicativeAchievement: { score: 4, justificationEs: 'Registro adecuado.' },
    organisation: { score: 3, justificationEs: 'Faltan conectores.' },
    language: { score: 4, justificationEs: 'Buen control gramatical.' },
  },
  overallEs: 'Buen texto.',
  strengthsEs: ['Ideas claras'],
  improvementsEs: ['Más conectores'],
  corrections: [],
  upgrades: [],
  taskCompletionEs: 'Cumple la tarea.',
  estimatedLevel: 'B2',
});

/**
 * @param {{ AiError?: new (code: string, options?: { retryAfterSeconds?: number, message?: string }) => Error }} [options]
 * @returns {import('../../ports/ai.js').AiFeedbackClient}
 */
export function createFakeAnthropicClient({ AiError = DefaultAiError } = {}) {
  const unavailable = async () => {
    throw new AiError('AI_UNAVAILABLE', { message: 'La IA simulada solo corrige Writing.' });
  };

  return {
    async reviewWriting() {
      return { feedback: structuredClone(SAMPLE_FEEDBACK), model: AI_MODELS.writing, usage: { inputTokens: 2500, outputTokens: 4000 } };
    },
    explainMistake: unavailable,
    generateTask: unavailable,
    reviewSpeaking: unavailable,
    async testKey() {
      return { ok: true, unavailableModels: [] };
    },
  };
}
