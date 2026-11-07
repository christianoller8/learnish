// AiStudyService: explanations of mistakes, generated exercises and Speaking feedback (MEJORAS R10, R18, R19).
// Every call to Claude goes through `billed()`: it checks nothing itself, but it writes the common `ai_call` log,
// so the daily caps, the cost shown in Settings and the "in progress" guard all read the same rows.
import { AI_LIMITS, AI_MODELS } from '../config.js';
import { DomainError } from '../domain/errors.js';
import { buildExplainInput, keyHash, responseKey, trimToSentence } from '../domain/explain.js';
import { gradeAnswer } from '../domain/grading.js';
import { conflict, notFound, stamp } from './common.js';
import { aiErrorMessage, AI_PENDING_TIMEOUT_MS } from './writing.js';

const COMING_SOON = 'Esta función está en camino.';
const MAX_EXPLANATION_FIELD = 600;

/** Messages of the AI codes that name the feature; every other code uses the general text of Writing. */
const REFUSED_ES = {
  explain: 'Claude no ha podido explicar este error.',
};

/**
 * @param {{ adapters: object, clock: object, ai: object, gamification: object, config: object }} deps
 */
// eslint-disable-next-line no-unused-vars -- gamification is used by the features that follow
export function createAiStudyService({ adapters, clock, ai, gamification, config }) {
  const { content, generated, attempts, aiUsage, secrets, profile } = adapters;
  const limits = config.aiLimits ?? AI_LIMITS;
  const models = config.aiModels ?? AI_MODELS;
  const comingSoon = () => {
    throw notFound(COMING_SOON);
  };

  /** Keys of the calls running right now, so a double click does not pay twice. */
  const inFlight = new Set();

  const findTask = (id) => content.getTask(id) ?? generated.getTask(id);
  const findQuestion = (id) => content.getQuestion(id) ?? generated.getQuestion(id);

  /** Calls left pending by a server that stopped mid-request stop counting. */
  function expireStale() {
    const now = clock.now();
    aiUsage.expirePending({ olderThan: now - AI_PENDING_TIMEOUT_MS, finishedAt: now });
  }

  /** The saved API key; 409 AI_KEY_MISSING when there is none. */
  function requireKey(message) {
    const apiKey = secrets.getApiKey();
    if (!apiKey) throw conflict(message, 'AI_KEY_MISSING');
    return apiKey;
  }

  function requireConsent(message) {
    if (!profile.get().aiConsentAt) throw conflict(message, 'AI_CONSENT_REQUIRED');
  }

  /** 429 AI_DAILY_LIMIT once the billable calls of today reach the cap of the feature. */
  function requireBudget(feature, message) {
    if (aiUsage.countBilledForDay(feature, clock.today()) >= limits[feature]) throw new DomainError('AI_DAILY_LIMIT', message);
  }

  /**
   * Logs the call as pending, runs it and closes the row with its tokens (or its error). A failure becomes a
   * DomainError with the code of the AiError and a Spanish message.
   * @template T
   * @param {{ feature: import('../types.js').AiFeature, refType: string, refId: string, model: string, refusedEs: string }} meta
   * @param {() => Promise<{ model: string, usage: import('../types.js').AiUsage } & T>} send
   * @returns {Promise<{ model: string, usage: import('../types.js').AiUsage } & T>}
   */
  async function billed({ feature, refType, refId, model, refusedEs }, send) {
    const { now, day } = stamp(clock);
    const callId = aiUsage.insertCall({ feature, refType, refId, dayKey: day, model, requestedAt: now });
    try {
      const result = await send();
      aiUsage.finishCall(callId, {
        status: 'ok',
        model: result.model,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        cacheReadTokens: result.usage.cacheReadTokens ?? 0,
        cacheWriteTokens: result.usage.cacheWriteTokens ?? 0,
        finishedAt: clock.now(),
      });
      return result;
    } catch (error) {
      const code = error?.name === 'AiError' ? error.code : 'AI_UNAVAILABLE';
      aiUsage.finishCall(callId, { status: 'error', errorCode: code, finishedAt: clock.now() });
      const message = code === 'AI_REFUSED' ? refusedEs : aiErrorMessage(code);
      throw new DomainError(code, message, error?.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : undefined);
    }
  }

  // ---------------------------------------------------------------- R10 explain a mistake

  async function explain(attemptId) {
    expireStale();
    const attempt = attempts.getAttempt(attemptId);
    if (!attempt) throw notFound('No existe ese intento.');
    if (attempt.score >= attempt.maxScore) throw conflict('Esta respuesta ya es correcta.', 'NOT_WRONG');
    const task = findTask(attempt.taskId);
    const question = findQuestion(attempt.questionId);
    if (!task || !question) throw notFound('Esta pregunta ya no existe.');
    const apiKey = requireKey('Para pedir explicaciones con IA, añade tu clave en Ajustes.');
    requireConsent('Se envían a Anthropic la pregunta y tu respuesta. Dalo por bueno en Ajustes.');

    const rkey = responseKey(question.format, attempt.response);
    const hash = keyHash(question);
    const view = (payload, extra) => ({ attemptId, questionId: question.id, ...extra, ...payload });
    const cached = aiUsage.getExplanation(question.id, rkey);
    if (cached && cached.keyHash === hash) return { explanation: view(cached.payload, { model: cached.model, cached: true, createdAt: cached.createdAt }) };

    requireBudget('explain', `Has llegado al límite de ${limits.explain} explicaciones al día.`);
    const flight = `${question.id}|${rkey}`;
    if (inFlight.has(flight)) throw conflict('Ya se está explicando esta respuesta.', 'AI_IN_PROGRESS');
    inFlight.add(flight);
    try {
      const grade = gradeAnswer(question, attempt.response, { userAccepted: attempts.listUserAcceptedAnswers(question.id) });
      const input = buildExplainInput({ task, question, attempt, grade });
      const result = await billed(
        { feature: 'explain', refType: 'attempt', refId: String(attemptId), model: models.explain, refusedEs: REFUSED_ES.explain },
        () => ai.explainMistake(input, apiKey),
      );
      const payload = {
        whyWrongEs: trimToSentence(result.explanation.whyWrongEs, MAX_EXPLANATION_FIELD),
        whyRightEs: trimToSentence(result.explanation.whyRightEs, MAX_EXPLANATION_FIELD),
        tipEs: trimToSentence(result.explanation.tipEs, MAX_EXPLANATION_FIELD),
      };
      const createdAt = clock.now();
      aiUsage.saveExplanation({ questionId: question.id, responseKey: rkey, keyHash: hash, model: result.model, payload, createdAt });
      return { explanation: view(payload, { model: result.model, cached: false, createdAt }) };
    } finally {
      inFlight.delete(flight);
    }
  }

  return {
    /** R10: explains why an attempt was wrong. */
    explain,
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
