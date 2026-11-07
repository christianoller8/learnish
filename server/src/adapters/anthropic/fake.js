// Simulated Claude client for end-to-end tests (`LEARNISH_AI_FAKE=1`, MEJORAS §2.7): it never reaches the network.
// Every feature answers with a fixed, valid output and plausible token usage; Speaking arrives later.
import { AI_MODELS } from '../../config.js';
import { GENERATION_TYPES } from '../../content-schema/generation.js';
import { AiError as DefaultAiError } from '../errors.js';
import { sampleDraft } from './fake-drafts.js';

export { sampleDraft } from './fake-drafts.js';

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

/** Sample explanation of a mistake; it satisfies EXPLAIN_SCHEMA. */
export const SAMPLE_EXPLANATION = Object.freeze({
  whyWrongEs: 'Tu respuesta no encaja en esta frase: el hueco pide otra estructura.',
  whyRightEs: 'La respuesta correcta es la que completa la expresión fija, por ejemplo *take part in*.',
  tipEs: 'Aprende la expresión completa, no solo la palabra suelta.',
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
    async explainMistake() {
      return { explanation: structuredClone(SAMPLE_EXPLANATION), model: AI_MODELS.explain, usage: { inputTokens: 1200, outputTokens: 600, cacheReadTokens: 0, cacheWriteTokens: 0 } };
    },
    async generateTask(input) {
      if (!GENERATION_TYPES.includes(input?.type)) throw new AiError('AI_UNAVAILABLE', { message: 'La IA simulada no sabe generar este tipo de ejercicio.' });
      return { draft: sampleDraft(input.type), model: AI_MODELS.generate, usage: { inputTokens: 3000, outputTokens: 7000, cacheReadTokens: 0, cacheWriteTokens: 0 } };
    },
    reviewSpeaking: unavailable,
    async testKey() {
      return { ok: true, unavailableModels: [] };
    },
  };
}
