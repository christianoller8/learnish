// AiStudyService: explanations of mistakes, generated exercises and Speaking feedback (MEJORAS R10, R18, R19).
// Every call to Claude goes through `billed()`, which writes the common `ai_call` log: the daily caps, the cost shown
// in Settings and the "in progress" guard all read the same rows. Each feature checks its own requirements first.
import { AI_LIMITS, AI_MODELS } from '../config.js';
import { GENERATION_TYPES } from '../content-schema/generation.js';
import { projectContent } from '../content-schema/project.js';
import { validateContent } from '../content-schema/validate.js';
import { DomainError } from '../domain/errors.js';
import { buildExplainInput, keyHash, responseKey, trimToSentence } from '../domain/explain.js';
import { assembleTask, generatedId, generatedPath } from '../domain/generation.js';
import { gradeAnswer } from '../domain/grading.js';
import { conflict, invalid, notFound, stamp } from './common.js';
import { recordingView } from './speaking.js';
import { aiErrorMessage, AI_PENDING_TIMEOUT_MS } from './writing.js';

const MAX_EXPLANATION_FIELD = 600;
const MAX_TOPIC = 60;
const MAX_NOTE = 500;
const MAX_AVOID_TITLES = 30;
const MAX_REPAIR_ISSUES = 10;
const MAX_SHOWN_ISSUES = 5;
/**
 * A generation or Speaking review that started within this window and has not answered is still running. It is the same
 * time a pending row lives, and both are longer than the slowest call: the SDK is set to retry the long Opus calls at
 * most once (generate: none), and each try can repeat once more without the fallback beta (adapters/anthropic/client.js).
 */
const GENERATION_WINDOW_MS = AI_PENDING_TIMEOUT_MS;
/** Features whose timeouts count against the daily cap: the model may have worked (and been charged) until the cut. */
const TIMEOUT_IS_BILLED = new Set(['generate', 'generate_repair', 'speaking']);
const MAX_TRANSCRIPT = 5000;
const MIN_FEEDBACK_WORDS = 20;
const MAX_FEEDBACK_TAKES = 8;
const MAX_CORRECTIONS = 8;
const MAX_USEFUL_PHRASES = 6;

/** The record of an AI feedback as the client sees it: the day key is only for the server. */
const withoutDay = (record) => Object.fromEntries(Object.entries(record).filter(([key]) => key !== 'dayKey'));

/** Messages of the AI codes that name the feature; every other code uses the general text of Writing. */
const REFUSED_ES = {
  explain: 'Claude no ha podido explicar este error.',
  generate: 'Claude no ha podido generar este ejercicio.',
  speaking: 'Claude no ha podido evaluar esta transcripción.',
};

/**
 * @param {{ adapters: object, clock: object, ai: object, gamification: object, config: object }} deps
 */
// eslint-disable-next-line no-unused-vars -- Speaking feedback pays no XP, so the service has no use for gamification
export function createAiStudyService({ adapters, clock, ai, gamification, config, log = { warn() {}, error() {} } }) {
  const { content, generated, attempts, aiUsage, secrets, profile, speaking } = adapters;
  const limits = config.aiLimits ?? AI_LIMITS;
  const models = config.aiModels ?? AI_MODELS;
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
   * Logs the call as pending, runs it and closes the row with its tokens (or its error). A failure of the Anthropic call
   * becomes a DomainError with the code of the AiError and a Spanish message; a failure of the local work after a paid
   * answer never turns into an AI error: the call is recorded first and the original error is logged and rethrown.
   * `refId` may be a function, read once the answer arrived (with the result): the number of a generated task is only
   * known then.
   * @template T
   * @param {{ feature: import('../types.js').AiFeature, refType: string, refId: string|((result: T) => string|undefined), model: string, refusedEs: string }} meta
   * @param {() => Promise<{ model: string, usage: import('../types.js').AiUsage } & T>} send  only the call to Claude
   * @returns {Promise<{ model: string, usage: import('../types.js').AiUsage } & T>}
   */
  async function billed({ feature, refType, refId, model, refusedEs }, send) {
    const { now, day } = stamp(clock);
    const callId = aiUsage.insertCall({ feature, refType, ...(typeof refId === 'string' ? { refId } : {}), dayKey: day, model, requestedAt: now });
    let result;
    try {
      result = await send();
    } catch (error) {
      const known = error?.name === 'AiError';
      const code = known ? error.code : 'AI_UNAVAILABLE';
      if (!known) log.error(`Fallo inesperado en una llamada de IA (${feature}): ${error?.message ?? error}`);
      const usage = error?.usage;
      aiUsage.finishCall(callId, {
        status: 'error',
        errorCode: error?.timedOut === true && TIMEOUT_IS_BILLED.has(feature) ? 'AI_TIMEOUT' : code,
        ...(usage ? { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, cacheReadTokens: usage.cacheReadTokens ?? 0, cacheWriteTokens: usage.cacheWriteTokens ?? 0 } : {}),
        finishedAt: clock.now(),
      });
      const message = code === 'AI_REFUSED' ? refusedEs : aiErrorMessage(code);
      throw new DomainError(code, message, error?.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : undefined);
    }
    // The call is paid for: record it before any local work that could fail.
    let lateRefId;
    let localError = null;
    if (typeof refId === 'function') {
      try {
        lateRefId = refId(result);
      } catch (error) {
        localError = error;
        log.error(`Fallo local tras una llamada de IA ya pagada (${feature}): ${error?.message ?? error}`);
      }
    }
    aiUsage.finishCall(callId, {
      status: 'ok',
      model: result.model,
      ...(lateRefId !== undefined ? { refId: lateRefId } : {}),
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      cacheReadTokens: result.usage.cacheReadTokens ?? 0,
      cacheWriteTokens: result.usage.cacheWriteTokens ?? 0,
      finishedAt: clock.now(),
    });
    if (localError) throw localError;
    return result;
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

  // ---------------------------------------------------------------- R18 generated exercises

  const issueText = (issue) => `${issue.path || '/'}: ${issue.message}`;

  /** Completes the draft, validates it and, when it is valid, projects it. A bad draft is a result, not an exception. */
  function build(type, id, difficulty, draft) {
    let data;
    try {
      data = assembleTask({ type, id, difficulty, draft });
    } catch (error) {
      return { ok: false, issues: [error.message] };
    }
    const { errors, valid, warnings } = validateContent([{ path: generatedPath(id), data }], { mode: 'partial' });
    if (errors.length > 0 || valid.length !== 1) return { ok: false, issues: errors.map(issueText) };
    const bundle = projectContent(valid);
    return { ok: true, data: valid[0].data, task: bundle.tasks[0], questions: bundle.questions, warnings: warnings.map(issueText) };
  }

  /** Titles of the generated and curated tasks of the type, so Claude writes something different. */
  function titlesToAvoid(type) {
    const mine = generated.list({ type }).map((task) => task.title);
    const curated = content.listTasks({ type }).map((task) => task.title);
    return [...new Set([...mine, ...curated])].slice(0, MAX_AVOID_TITLES);
  }

  /** GeneratedTaskSummary of the client contract. */
  function summary(task) {
    const progress = attempts.taskProgress([task.id])[0];
    return {
      id: task.id,
      type: task.type,
      title: task.title,
      difficulty: task.difficulty,
      topic: task.topic,
      status: task.status,
      questionCount: task.questionIds.length,
      createdAt: task.createdAt,
      model: task.model,
      warnings: task.warnings,
      flagNote: task.flagNote,
      progress: {
        sessions: progress.sessions,
        completedSessions: progress.completedSessions,
        bestScore: progress.bestScore,
        bestMax: progress.bestMax,
        lastAt: progress.lastAt,
      },
    };
  }

  let generating = false;

  async function generate({ type, difficulty = 2, topic = null } = {}) {
    if (!GENERATION_TYPES.includes(type)) throw invalid('Ese tipo de ejercicio no se puede generar.');
    if (![1, 2, 3].includes(difficulty)) throw invalid('La dificultad debe ser 1, 2 o 3.');
    const cleanTopic = typeof topic === 'string' && topic.trim() !== '' ? topic.trim() : null;
    if (cleanTopic !== null && cleanTopic.length > MAX_TOPIC) throw invalid(`El tema puede tener como mucho ${MAX_TOPIC} caracteres.`);

    expireStale();
    const apiKey = requireKey('Para generar ejercicios con IA, añade tu clave en Ajustes.');
    requireConsent('Se enviarán a Anthropic el tipo, la dificultad y el tema que elijas. Dalo por bueno en Ajustes.');
    if (generating || aiUsage.hasPending('generate', clock.now() - GENERATION_WINDOW_MS)) throw conflict('Ya hay un ejercicio generándose. Espera a que termine.', 'AI_IN_PROGRESS');
    requireBudget('generate', `Has llegado al límite de ${limits.generate} ejercicios generados al día.`);

    generating = true;
    try {
      const input = { type, difficulty, topic: cleanTopic, avoidTitles: titlesToAvoid(type), repair: null };
      const meta = { refType: 'generated_task', model: models.generate, refusedEs: REFUSED_ES.generate };
      let id;
      // The number is taken once a draft arrived (after the call is recorded) and kept for the repair: numbers are never reused.
      const refId = () => {
        id ??= generatedId(type, generated.nextSequence());
        return id;
      };
      const first = await billed({ ...meta, feature: 'generate', refId }, () => ai.generateTask(input, apiKey));
      let built = build(type, id, difficulty, first.draft);
      let kept = first;
      if (!built.ok) {
        const repair = { previous: first.draft, issues: built.issues.slice(0, MAX_REPAIR_ISSUES) };
        const second = await billed({ ...meta, feature: 'generate_repair', refId }, () => ai.generateTask({ ...input, repair }, apiKey));
        built = build(type, id, difficulty, second.draft);
        kept = second;
        if (!built.ok) {
          throw new DomainError('AI_BAD_RESPONSE', 'Claude no ha conseguido escribir un ejercicio válido. Inténtalo de nuevo.', { issues: built.issues.slice(0, MAX_SHOWN_ISSUES) });
        }
      }
      generated.insert(
        {
          id,
          type,
          title: built.data.title,
          difficulty,
          tags: built.data.tags,
          topic: cleanTopic,
          source: built.data,
          publicPayload: { ...built.task.publicPayload, pool: 'generated' },
          warnings: built.warnings,
          model: kept.model,
          createdAt: clock.now(),
        },
        built.questions,
      );
      return { task: summary(generated.getTask(id)) };
    } finally {
      generating = false;
    }
  }

  function listGenerated({ type, status } = {}) {
    const filter = { ...(type ? { type } : {}), ...(status ? { status } : {}) };
    return {
      items: generated.list(filter).map(summary),
      usage: { usedToday: aiUsage.countBilledForDay('generate', clock.today()), dailyLimit: limits.generate },
    };
  }

  function updateGenerated(id, { status, note } = {}) {
    if (status !== 'active' && status !== 'flagged') throw invalid('El estado debe ser active o flagged.');
    const text = typeof note === 'string' ? note.trim() : '';
    if (text.length > MAX_NOTE) throw invalid(`La nota puede tener como mucho ${MAX_NOTE} caracteres.`);
    const task = generated.setStatus(id, status, text === '' ? null : text, clock.now());
    if (!task) throw notFound('No existe ese ejercicio generado.');
    return { task: summary(task) };
  }

  function removeGenerated(id) {
    if (!generated.remove(id)) throw notFound('No existe ese ejercicio generado.');
  }

  // ---------------------------------------------------------------- R19 Speaking transcripts and feedback

  const countWords = (text) => text.split(/\s+/).filter(Boolean).length;

  function saveTranscript(recordingId, { text, lang, engine, edited = false, confidence = null }) {
    const row = speaking.getRecording(recordingId);
    if (!row) throw notFound('No existe esa grabación.');
    const clean = typeof text === 'string' ? text.trim() : '';
    if (clean === '' || clean.length > MAX_TRANSCRIPT) throw invalid(`La transcripción debe tener entre 1 y ${MAX_TRANSCRIPT} caracteres.`);
    if (engine === 'web-speech' && !profile.get().speechConsentAt) {
      throw conflict('Activa la transcripción por voz en Ajustes para guardar el texto que reconoce el navegador.', 'SPEECH_CONSENT_REQUIRED');
    }
    const meta = { lang, engine, edited: edited === true, confidence: typeof confidence === 'number' ? confidence : null, wordCount: countWords(clean), savedAt: clock.now() };
    return { recording: recordingView(speaking.saveTranscript(recordingId, { text: clean, meta })) };
  }

  /** Part-specific fields of the task that the examiner prompt needs. */
  function describeSpeakingTask(task) {
    const p = task.publicPayload;
    const scenes = p.scenes?.map(({ caption, description }) => ({ caption, description }));
    return Object.fromEntries(
      Object.entries({
        title: task.title,
        examinerPrompt: p.examinerPrompt,
        questions: p.questions,
        question: p.question,
        followUp: p.followUp,
        scenes,
        centralQuestion: p.centralQuestion,
        prompts: p.prompts,
        decisionQuestion: p.decisionQuestion,
        partnerLines: p.partnerLines,
      }).filter(([, value]) => value !== undefined),
    );
  }

  /** The prompt a take answered, as far as the task says (null when the index points at nothing). */
  function promptTextOf(task, index) {
    const p = task.publicPayload;
    const list = {
      'speaking.p1': p.questions,
      'speaking.p2': [p.question, p.followUp],
      'speaking.p3': [p.centralQuestion, p.decisionQuestion],
      'speaking.p4': p.questions,
    }[task.type];
    return list?.[index] ?? null;
  }

  let reviewingSpeaking = false;

  async function requestSpeakingFeedback({ taskId, recordingIds }) {
    expireStale();
    const task = content.getTask(taskId);
    if (!task || !task.type.startsWith('speaking.')) throw notFound('No existe esa tarea de Speaking.');
    const ids = [...new Set(recordingIds ?? [])];
    if (ids.length < 1 || ids.length > MAX_FEEDBACK_TAKES) throw invalid(`Elige entre 1 y ${MAX_FEEDBACK_TAKES} tomas.`);
    const rows = ids.map((id) => {
      const row = speaking.getRecording(id);
      if (!row || row.taskId !== taskId) throw notFound('Una de las grabaciones no existe o no es de esta tarea.');
      return row;
    });
    if (rows.some((row) => row.transcript === null || row.transcriptMeta === null)) throw conflict('Todas las tomas que envíes necesitan transcripción.', 'TRANSCRIPT_MISSING');
    const totalWords = rows.reduce((total, row) => total + row.transcriptMeta.wordCount, 0);
    if (totalWords < MIN_FEEDBACK_WORDS) throw conflict(`Hacen falta al menos ${MIN_FEEDBACK_WORDS} palabras entre todas las tomas para pedir feedback.`, 'TRANSCRIPT_TOO_SHORT');
    const apiKey = requireKey('Para pedir feedback de Speaking con IA, añade tu clave en Ajustes.');
    requireConsent('Se envían a Anthropic las transcripciones de tus tomas (no el audio). Dalo por bueno en Ajustes.');
    if (reviewingSpeaking || aiUsage.hasPending('speaking', clock.now() - GENERATION_WINDOW_MS)) throw conflict('Ya hay un feedback de Speaking en curso. Espera a que termine.', 'AI_IN_PROGRESS');
    requireBudget('speaking', `Has llegado al límite de ${limits.speaking} feedbacks de Speaking al día.`);

    const ordered = [...rows].sort((a, b) => a.promptIndex - b.promptIndex || a.id - b.id);
    const takes = ordered.map((row) => ({
      recordingId: row.id,
      promptIndex: row.promptIndex,
      promptText: promptTextOf(task, row.promptIndex),
      transcript: row.transcript,
      wordCount: row.transcriptMeta.wordCount,
      durationMs: row.durationMs,
      wordsPerMinute: row.durationMs > 0 ? Math.round(row.transcriptMeta.wordCount / (row.durationMs / 60_000)) : 0,
      engine: row.transcriptMeta.engine,
      edited: row.transcriptMeta.edited,
    }));
    const input = { taskType: task.type, part: task.part, task: describeSpeakingTask(task), takes };

    reviewingSpeaking = true;
    try {
      const result = await billed({ feature: 'speaking', refType: 'speaking_task', refId: taskId, model: models.speaking, refusedEs: REFUSED_ES.speaking }, () => ai.reviewSpeaking(input, apiKey));
      const feedback = {
        ...result.feedback,
        corrections: result.feedback.corrections.slice(0, MAX_CORRECTIONS),
        usefulLanguage: result.feedback.usefulLanguage.slice(0, MAX_USEFUL_PHRASES),
      };
      const { now, day } = stamp(clock);
      const record = speaking.insertAiFeedback({
        taskId,
        recordingIds: ids,
        transcripts: takes.map(({ recordingId, promptIndex, transcript, wordCount }) => ({ recordingId, promptIndex, text: transcript, wordCount })),
        feedback,
        model: result.model,
        createdAt: now,
        dayKey: day,
      });
      return { feedback: withoutDay(record) };
    } finally {
      reviewingSpeaking = false;
    }
  }

  function listSpeakingFeedback({ taskId }) {
    return { items: speaking.listAiFeedback({ taskId }).map(withoutDay) };
  }

  return {
    /** R10: explains why an attempt was wrong. */
    explain,
    /** R18: asks Claude for a new exercise and stores it. */
    generate,
    listGenerated,
    updateGenerated,
    removeGenerated,
    /** R19: stores the transcript of a recording and reviews it with Claude. */
    saveTranscript,
    requestSpeakingFeedback,
    listSpeakingFeedback,
  };
}
