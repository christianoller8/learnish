import { ApiError } from './errors.js';

/**
 * API client: one method per endpoint of ARCHITECTURE §7. Every method returns the parsed JSON body
 * (`null` for 204) or throws `ApiError`. Every read/write method accepts a trailing
 * `{ signal }` option (TanStack Query passes its AbortSignal).
 *
 * Typedefs for the DTOs are in ./types.js.
 */

const DEFAULT_TIMEOUT_MS = 30_000;
const AI_TIMEOUT_MS = 150_000;
const EXPLAIN_TIMEOUT_MS = 45_000;
const GENERATE_TIMEOUT_MS = 270_000;
const AUDIO_TYPES = ['audio/webm', 'audio/ogg', 'audio/mp4'];

/**
 * @typedef {object} ApiClientOptions
 * @property {string} [baseUrl]  default "/api"
 * @property {typeof fetch} [fetchImpl]  injectable for tests
 * @property {number} [timeoutMs]  default 30000
 * @property {(error: ApiError) => void} [onNetworkError]  called when the server cannot be reached
 * @property {() => void} [onReachable]  called whenever any HTTP response arrives
 */

/**
 * Builds a query string, skipping undefined/null values.
 * @param {Record<string, unknown>} [params]
 */
function queryString(params) {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

const enc = encodeURIComponent;

/**
 * @param {ApiClientOptions} [options]
 */
export function createApiClient({ baseUrl = '/api', fetchImpl, timeoutMs = DEFAULT_TIMEOUT_MS, onNetworkError, onReachable } = {}) {
  const base = baseUrl.replace(/\/+$/, '');

  /**
   * @param {string} method
   * @param {string} path
   * @param {{ query?: Record<string, unknown>, body?: unknown, rawBody?: BodyInit, contentType?: string, timeout?: number, signal?: AbortSignal, keepalive?: boolean }} [opts]
   */
  async function request(method, path, opts = {}) {
    const doFetch = fetchImpl ?? globalThis.fetch.bind(globalThis);
    const headers = { Accept: 'application/json', 'X-Learnish-Client': '1' };
    let body;
    if (opts.rawBody !== undefined) {
      body = opts.rawBody;
      if (opts.contentType) headers['Content-Type'] = opts.contentType;
    } else if (opts.body !== undefined) {
      body = JSON.stringify(opts.body);
      headers['Content-Type'] = 'application/json';
    }

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, opts.timeout ?? timeoutMs);
    const outer = opts.signal;
    const onOuterAbort = () => controller.abort();
    if (outer) {
      if (outer.aborted) controller.abort();
      else outer.addEventListener('abort', onOuterAbort, { once: true });
    }

    /** @type {RequestInit} */
    const init = { method, headers, signal: controller.signal };
    if (body !== undefined) init.body = body;
    if (opts.keepalive) init.keepalive = true;

    let response;
    try {
      response = await doFetch(`${base}${path}${queryString(opts.query)}`, init);
    } catch (cause) {
      if (timedOut) throw new ApiError(0, 'TIMEOUT', 'El servidor tarda demasiado en responder.');
      if (cause?.name === 'AbortError') throw new ApiError(0, 'ABORTED', 'Petición cancelada.');
      const error = new ApiError(0, 'NETWORK', 'No puedo conectar con LEARNISH');
      onNetworkError?.(error);
      throw error;
    } finally {
      clearTimeout(timer);
      outer?.removeEventListener('abort', onOuterAbort);
    }

    onReachable?.();
    if (response.status === 204) return null;

    let payload = null;
    const text = await response.text().catch(() => '');
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = null;
      }
    }
    if (!response.ok) {
      const err = payload?.error;
      throw new ApiError(
        response.status,
        err?.code ?? 'HTTP_ERROR',
        err?.message ?? `El servidor ha respondido con un error (${response.status}).`,
        err?.details,
      );
    }
    return payload;
  }

  const get = (path, query, opts) => request('GET', path, { query, ...opts });
  const post = (path, body, opts) => request('POST', path, { body, ...opts });

  return {
    // ---- Health, catalogue, content (§7.3) ----
    /** @param {{signal?: AbortSignal}} [o] */
    getHealth: (o) => get('/health', undefined, o),
    getCatalog: (o) => get('/catalog', undefined, o),
    /** @param {{ type?: string, paper?: string, pool?: string }} [filters] */
    listTasks: (filters, o) => get('/tasks', filters, o),
    getTask: (id, o) => get(`/tasks/${enc(id)}`, undefined, o),
    listTheory: (o) => get('/theory', undefined, o),
    getTheory: (id, o) => get(`/theory/${enc(id)}`, undefined, o),
    markTheoryRead: (id, o) => post(`/theory/${enc(id)}/read`, undefined, o),
    listExams: (o) => get('/exams', undefined, o),
    getExam: (id, o) => get(`/exams/${enc(id)}`, undefined, o),
    /** @param {string} q  @param {{ limit?: number, signal?: AbortSignal }} [o] */
    search: (q, { limit, signal } = {}) => get('/search', { q, limit }, { signal }),

    // ---- Practice and error review (§7.4) ----
    /** @param {{ taskId: string, mode: 'practice'|'review'|'minitest' }} input */
    createPracticeSession: (input, o) => post('/practice/sessions', input, o),
    /** @param {number} sessionId  @param {{ questionId: string, response: object }[]} answers */
    submitAnswers: (sessionId, answers, o) => post(`/practice/sessions/${enc(sessionId)}/answers`, { answers }, o),
    finishPracticeSession: (sessionId, o) => post(`/practice/sessions/${enc(sessionId)}/finish`, undefined, o),
    acceptAttempt: (attemptId, o) => post(`/practice/attempts/${enc(attemptId)}/accept`, undefined, o),
    /** @param {{ taskId: string, questionId?: string, response?: string, note: string }} input */
    flagContent: (input, o) => post('/content-flags', input, o),
    getReviewSummary: (o) => get('/review/summary', undefined, o),
    /** @param {{ limit?: number }} [q] */
    getErrorQueue: (q, o) => get('/review/errors/queue', q, o),
    answerErrorCard: (cardId, response, o) => post(`/review/errors/${enc(cardId)}/answer`, { response }, o),

    // ---- Vocabulary (§7.5) ----
    listDecks: (o) => get('/vocab/decks', undefined, o),
    /** @param {{ deck?: string }} [q] */
    listVocabCards: (q, o) => get('/vocab/cards', q, o),
    /** @param {{ deck?: string, limit?: number, newLimit?: number }} [q] */
    getVocabQueue: (q, o) => get('/vocab/queue', q, o),
    /** @param {string} cardId  @param {'again'|'hard'|'good'|'easy'} grade */
    gradeVocabCard: (cardId, grade, o) => post(`/vocab/cards/${enc(cardId)}/grade`, { grade }, o),

    // ---- Progress, gamification, plan (§7.6) ----
    /** @param {{ days?: number }} [q] */
    getProgressSummary: (q, o) => get('/progress/summary', q, o),
    /** @param {{ days?: number }} [q] */
    getProgressHistory: (q, o) => get('/progress/history', q, o),
    getGamification: (o) => get('/gamification', undefined, o),
    getAlbum: (o) => get('/album', undefined, o),
    /** Marks the album as seen (clears the "Nuevo" pills). Call when the album page opens. */
    markAlbumSeen: (o) => post('/album/seen', undefined, o),
    /** @param {{ limit?: number }} [q] */
    listXpEvents: (q, o) => get('/xp/events', q, o),
    getTodayPlan: (o) => get('/plan/today', undefined, o),
    regenerateTodayPlan: (o) => post('/plan/today/regenerate', undefined, o),

    // ---- Profile and settings (§7.7) ----
    getProfile: (o) => get('/profile', undefined, o),
    /** @param {Partial<import('./types.js').Profile>} patch */
    updateProfile: (patch, o) => request('PATCH', '/profile', { body: patch, ...o }),
    getAiSettings: (o) => get('/settings/ai', undefined, o),
    saveApiKey: (apiKey, o) => request('PUT', '/settings/ai/key', { body: { apiKey }, ...o }),
    deleteApiKey: (o) => request('DELETE', '/settings/ai/key', o),
    testApiKey: (o) => post('/settings/ai/test', undefined, o),

    // ---- Writing (§7.8) ----
    listWritingTasks: (o) => get('/writing/tasks', undefined, o),
    /** @param {{ taskId: string, examSessionId?: number }} input */
    createWritingSubmission: (input, o) => post('/writing/submissions', input, o),
    /** @param {{ taskId?: string }} [q] */
    listWritingSubmissions: (q, o) => get('/writing/submissions', q, o),
    getWritingSubmission: (id, o) => get(`/writing/submissions/${enc(id)}`, undefined, o),
    /** @param {number} id  @param {{ text: string, version: number }} draft */
    saveWritingDraft: (id, draft, o) => request('PATCH', `/writing/submissions/${enc(id)}`, { body: draft, ...o }),
    /** @param {number} id  @param {{ version: number }} input */
    submitWriting: (id, input, o) => post(`/writing/submissions/${enc(id)}/submit`, input, o),
    saveWritingSelfAssessment: (id, scores, o) => request('PUT', `/writing/submissions/${enc(id)}/self-assessment`, { body: scores, ...o }),
    getModelAnswer: (taskId, o) => get(`/writing/tasks/${enc(taskId)}/model-answer`, undefined, o),
    /** AI feedback can take up to 150 s. */
    requestAiFeedback: (id, o) => post(`/writing/submissions/${enc(id)}/ai-feedback`, undefined, { timeout: AI_TIMEOUT_MS, ...o }),

    // ---- Speaking (§7.9) ----
    listSpeakingTasks: (o) => get('/speaking/tasks', undefined, o),
    /**
     * Uploads a recording as a raw body.
     * @param {{ taskId: string, part: number, promptIndex?: number, durationMs: number, examSessionId?: number }} meta
     * @param {Blob} blob  audio/webm, audio/ogg or audio/mp4 (codec parameters are stripped)
     */
    uploadRecording: (meta, blob, o) => {
      const base = (blob.type || '').split(';')[0].trim().toLowerCase();
      const contentType = AUDIO_TYPES.includes(base) ? base : blob.type;
      return request('POST', '/speaking/recordings', { query: meta, rawBody: blob, contentType, ...o });
    },
    /** @param {{ taskId?: string, examSessionId?: number }} [q] */
    listRecordings: (q, o) => get('/speaking/recordings', q, o),
    deleteRecording: (id, o) => request('DELETE', `/speaking/recordings/${enc(id)}`, o),
    /** URL of the audio bytes for an `<audio src>` (no request is made here). */
    recordingAudioUrl: (id) => `${base}/speaking/recordings/${enc(id)}/audio`,
    createSpeakingAssessment: (input, o) => post('/speaking/assessments', input, o),
    /** @param {{ taskId?: string, examSessionId?: number }} [q] */
    listSpeakingAssessments: (q, o) => get('/speaking/assessments', q, o),

    // ---- Mock exams (§7.10) ----
    /** @param {{ examId: string, allowPause: boolean }} input */
    createExamSession: (input, o) => post('/exam-sessions', input, o),
    /** @param {{ examId?: string, status?: string }} [q] */
    listExamSessions: (q, o) => get('/exam-sessions', q, o),
    getExamSession: (id, o) => get(`/exam-sessions/${enc(id)}`, undefined, o),
    /** @param {number} id  @param {'rue'|'writing'|'listening'|'speaking'} paper  @param {{ part2TaskId?: string }} [input] */
    startExamPaper: (id, paper, input, o) => post(`/exam-sessions/${enc(id)}/papers/${enc(paper)}/start`, input, o),
    /** @param {number} id  @param {{ questionId: string, response: object }[]} answers */
    saveExamAnswers: (id, answers, o) => request('PUT', `/exam-sessions/${enc(id)}/answers`, { body: { answers }, ...o }),
    /**
     * Timer heartbeat / pause / resume / settle. Pass `{ keepalive: true }` from `pagehide`
     * (`sendBeacon` cannot carry the mandatory header).
     * @param {number} id  @param {'heartbeat'|'pause'|'resume'|'settle'} action
     */
    examTimer: (id, action, o) => post(`/exam-sessions/${enc(id)}/timer`, { action }, o),
    submitExamPaper: (id, paper, o) => post(`/exam-sessions/${enc(id)}/papers/${enc(paper)}/submit`, undefined, o),
    abandonExamSession: (id, o) => post(`/exam-sessions/${enc(id)}/abandon`, undefined, o),
    getExamReport: (id, o) => get(`/exam-sessions/${enc(id)}/report`, undefined, o),

    // ---- v2.1: progress over time, challenges, AI study, speaking feedback (MEJORAS §2.8) ----
    /** @param {{ days?: number }} [q] */
    getComponentSeries: (q, o) => get('/progress/components', q, o),
    /** @param {{ component?: import('./types.js').Component, days?: number, limit?: number }} [q] */
    getAnswerStrip: (q, o) => get('/progress/answers', q, o),
    getReadiness: (o) => get('/progress/readiness', undefined, o),
    /** @param {{ week?: string }} [q]  Monday as YYYY-MM-DD */
    getWeeklySummary: (q, o) => get('/progress/weekly', q, o),
    getWeekChallenges: (o) => get('/challenges/week', undefined, o),
    /** @param {{ weeks?: number }} [q] */
    getChallengeHistory: (q, o) => get('/challenges/history', q, o),
    /** "Explícame este error": one Haiku call, up to 45 s. */
    explainAttempt: (attemptId, o) => post(`/practice/attempts/${enc(attemptId)}/explanation`, undefined, { timeout: EXPLAIN_TIMEOUT_MS, ...o }),
    /** @param {{ type: import('./types.js').GenerationType, difficulty?: 1|2|3, topic?: string }} input  generation can take up to 270 s */
    generateTask: (input, o) => post('/generated', input, { timeout: GENERATE_TIMEOUT_MS, ...o }),
    /** @param {{ type?: import('./types.js').GenerationType, status?: 'active'|'flagged' }} [q] */
    listGeneratedTasks: (q, o) => get('/generated', q, o),
    /** @param {string} id  @param {{ status: 'active'|'flagged', note?: string }} patch */
    updateGeneratedTask: (id, patch, o) => request('PATCH', `/generated/${enc(id)}`, { body: patch, ...o }),
    deleteGeneratedTask: (id, o) => request('DELETE', `/generated/${enc(id)}`, o),
    /** @param {number} recordingId  @param {{ text: string, lang: string, engine: 'web-speech'|'manual', edited: boolean, confidence: number|null }} input */
    saveRecordingTranscript: (recordingId, input, o) => request('PUT', `/speaking/recordings/${enc(recordingId)}/transcript`, { body: input, ...o }),
    /** @param {{ taskId: string, recordingIds: number[] }} input  up to 150 s */
    requestSpeakingFeedback: (input, o) => post('/speaking/feedback', input, { timeout: AI_TIMEOUT_MS, ...o }),
    /** @param {{ taskId: string }} q */
    listSpeakingFeedback: (q, o) => get('/speaking/feedback', q, o),

    // ---- Migration and client errors (§7.11) ----
    getLegacyStatus: (o) => get('/migration/legacy', undefined, o),
    /** @param {object} state  sanitised v1 state  @param {string} [sourceKey] */
    importLegacyState: (state, sourceKey = 'b2prep_state_v2', o) => post('/migration/legacy', { sourceKey, state }, o),
    /** @param {{ message: string, stack?: string, route?: string }} entry */
    reportClientError: (entry, o) => post('/client-errors', entry, o),
  };
}

/** @typedef {ReturnType<typeof createApiClient>} ApiClient */
