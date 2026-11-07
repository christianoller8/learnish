// Simulated Claude client for end-to-end tests (`LEARNISH_AI_FAKE=1`, MEJORAS §2.7): it never reaches the network.
// Every feature answers with a fixed, valid output and plausible token usage; Nothing here reaches Anthropic.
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

/** Sample Speaking feedback; it satisfies SPEAKING_FEEDBACK_SCHEMA. */
export const SAMPLE_SPEAKING_FEEDBACK = Object.freeze({
  scores: {
    grammarVocabulary: { score: 3, justificationEs: 'Estructuras sencillas con pocos errores.' },
    discourseManagement: { score: 3, justificationEs: 'Respuestas cortas pero coherentes.' },
    interactiveCommunication: { score: 4, justificationEs: 'Reaccionas bien a las preguntas.' },
    globalAchievement: { score: 3, justificationEs: 'Cumples la tarea con un nivel B2 básico.' },
  },
  overallEs: 'Una respuesta clara; amplía las ideas con ejemplos.',
  strengthsEs: ['Respondes a lo que se pregunta', 'Vocabulario adecuado al tema'],
  improvementsEs: ['Alarga las respuestas con razones', 'Usa más conectores'],
  corrections: [{ original: 'I am agree with you', corrected: 'I agree with you', explanationEs: "'Agree' es un verbo y no lleva 'am'.", category: 'grammar' }],
  usefulLanguage: [
    { phrase: 'To be honest, I would rather…', whenEs: 'Para dar tu preferencia con naturalidad.' },
    { phrase: 'That is a good point, but…', whenEs: 'Para reaccionar a tu compañero y matizar.' },
    { phrase: 'On the other hand,…', whenEs: 'Para contrastar dos ideas.' },
  ],
  taskAchievementEs: 'Has respondido a las preguntas de la tarea.',
  transcriptCaveatEs: 'La pronunciación no se evalúa a partir de un texto; esta valoración se basa solo en la transcripción.',
});

/**
 * @param {{ AiError?: new (code: string, options?: { retryAfterSeconds?: number, message?: string }) => Error }} [options]
 * @returns {import('../../ports/ai.js').AiFeedbackClient}
 */
export function createFakeAnthropicClient({ AiError = DefaultAiError } = {}) {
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
    async reviewSpeaking() {
      return { feedback: structuredClone(SAMPLE_SPEAKING_FEEDBACK), model: AI_MODELS.speaking, usage: { inputTokens: 2000, outputTokens: 3000, cacheReadTokens: 0, cacheWriteTokens: 0 } };
    },
    async testKey() {
      return { ok: true, unavailableModels: [] };
    },
  };
}
