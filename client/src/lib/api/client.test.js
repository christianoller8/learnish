import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiClient } from './client.js';
import { ApiError } from './errors.js';

/** Fake fetch that records calls and replies with the queued responses. */
function fakeFetch(...replies) {
  const calls = [];
  const queue = [...replies];
  const impl = vi.fn(async (url, init = {}) => {
    calls.push({ url, init });
    const next = queue.length > 1 ? queue.shift() : queue[0];
    if (typeof next === 'function') return next(url, init);
    return next;
  });
  impl.calls = calls;
  return impl;
}
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const empty = (status = 204) => new Response(null, { status });

function setup(reply = json({})) {
  const fetchImpl = fakeFetch(reply);
  const api = createApiClient({ fetchImpl });
  return { api, fetchImpl, last: () => fetchImpl.calls.at(-1) };
}

describe('request basics', () => {
  it('sends Accept and the mandatory client header on every request', async () => {
    const { api, last } = setup(json({ status: 'ok' }));
    await api.getHealth();
    expect(last().url).toBe('/api/health');
    expect(last().init.method).toBe('GET');
    expect(last().init.headers.Accept).toBe('application/json');
    expect(last().init.headers['X-Learnish-Client']).toBe('1');
  });

  it('sends JSON bodies with the right Content-Type', async () => {
    const { api, last } = setup(json({ ok: true }));
    await api.updateProfile({ theme: 'dark' });
    expect(last().init.method).toBe('PATCH');
    expect(last().init.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(last().init.body)).toEqual({ theme: 'dark' });
  });

  it('honours a custom baseUrl and trims the trailing slash', async () => {
    const fetchImpl = fakeFetch(json({}));
    const api = createApiClient({ baseUrl: 'http://127.0.0.1:5317/api/', fetchImpl });
    await api.getCatalog();
    expect(fetchImpl.calls[0].url).toBe('http://127.0.0.1:5317/api/catalog');
  });

  it('returns null for 204 responses', async () => {
    const { api } = setup(empty());
    await expect(api.deleteApiKey()).resolves.toBeNull();
  });

  it('skips undefined and null query params and encodes the rest', async () => {
    const { api, last } = setup(json({ items: [] }));
    await api.listTasks({ type: 'rue.p2', paper: undefined, pool: null });
    expect(last().url).toBe('/api/tasks?type=rue.p2');
    await api.search('how are you? & más', { limit: 5 });
    expect(last().url).toBe('/api/search?q=how+are+you%3F+%26+m%C3%A1s&limit=5');
  });
});

describe('errors', () => {
  it('maps a §7.2 error body to ApiError', async () => {
    const { api } = setup(json({ error: { code: 'ALREADY_ANSWERED', message: 'Ya respondida', details: { questionId: 'q1' } } }, 409));
    const error = await api.submitAnswers(3, [{ questionId: 'q1', response: { choice: 1 } }]).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'ALREADY_ANSWERED', message: 'Ya respondida', details: { questionId: 'q1' } });
  });

  it('falls back to a generic error for non-JSON failures', async () => {
    const { api } = setup(new Response('<html>boom</html>', { status: 502 }));
    const error = await api.getHealth().catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(502);
    expect(error.code).toBe('HTTP_ERROR');
  });

  it('turns a rejected fetch into NETWORK and calls onNetworkError', async () => {
    const onNetworkError = vi.fn();
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const api = createApiClient({ fetchImpl, onNetworkError });
    const error = await api.getHealth().catch((e) => e);
    expect(error).toMatchObject({ status: 0, code: 'NETWORK', message: 'No puedo conectar con LEARNISH' });
    expect(onNetworkError).toHaveBeenCalledWith(error);
  });

  it('calls onReachable after a response arrives, even an error one', async () => {
    const onReachable = vi.fn();
    const api = createApiClient({ fetchImpl: fakeFetch(json({ error: { code: 'NOT_FOUND', message: 'x' } }, 404)), onReachable });
    await api.getTask('nope').catch(() => {});
    expect(onReachable).toHaveBeenCalled();
  });
});

describe('timeouts', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const hanging = () =>
    vi.fn((url, init) => new Promise((resolve, reject) => init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))));

  it('rejects with TIMEOUT after 30 s by default', async () => {
    const api = createApiClient({ fetchImpl: hanging() });
    const promise = api.getHealth().catch((e) => e);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await promise).toMatchObject({ status: 0, code: 'TIMEOUT' });
  });

  it('gives AI feedback 150 s', async () => {
    const api = createApiClient({ fetchImpl: hanging() });
    let settled = false;
    const promise = api.requestAiFeedback(7).catch((e) => e).finally(() => (settled = true));
    await vi.advanceTimersByTimeAsync(149_000);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1_500);
    expect(await promise).toMatchObject({ code: 'TIMEOUT' });
  });

  it('a caller abort is not reported as a timeout', async () => {
    const api = createApiClient({ fetchImpl: hanging() });
    const controller = new AbortController();
    const promise = api.getHealth({ signal: controller.signal }).catch((e) => e);
    controller.abort();
    expect(await promise).toMatchObject({ code: 'ABORTED' });
  });
});

describe('endpoint mapping (§7)', () => {
  /** [label, call, method, url, body] */
  const cases = [
    ['getCatalog', (a) => a.getCatalog(), 'GET', '/api/catalog'],
    ['listTasks', (a) => a.listTasks({ paper: 'rue', pool: 'practice' }), 'GET', '/api/tasks?paper=rue&pool=practice'],
    ['getTask', (a) => a.getTask('rue-p2-001'), 'GET', '/api/tasks/rue-p2-001'],
    ['listTheory', (a) => a.listTheory(), 'GET', '/api/theory'],
    ['getTheory', (a) => a.getTheory('grammar-conditionals'), 'GET', '/api/theory/grammar-conditionals'],
    ['markTheoryRead', (a) => a.markTheoryRead('grammar-conditionals'), 'POST', '/api/theory/grammar-conditionals/read'],
    ['listExams', (a) => a.listExams(), 'GET', '/api/exams'],
    ['getExam', (a) => a.getExam('mock-1'), 'GET', '/api/exams/mock-1'],
    ['createPracticeSession', (a) => a.createPracticeSession({ taskId: 't1', mode: 'practice' }), 'POST', '/api/practice/sessions', { taskId: 't1', mode: 'practice' }],
    ['submitAnswers', (a) => a.submitAnswers(5, [{ questionId: 'q', response: { text: 'x' } }]), 'POST', '/api/practice/sessions/5/answers', { answers: [{ questionId: 'q', response: { text: 'x' } }] }],
    ['finishPracticeSession', (a) => a.finishPracticeSession(5), 'POST', '/api/practice/sessions/5/finish'],
    ['acceptAttempt', (a) => a.acceptAttempt(9), 'POST', '/api/practice/attempts/9/accept'],
    ['flagContent', (a) => a.flagContent({ taskId: 't', note: 'n' }), 'POST', '/api/content-flags', { taskId: 't', note: 'n' }],
    ['getReviewSummary', (a) => a.getReviewSummary(), 'GET', '/api/review/summary'],
    ['getErrorQueue', (a) => a.getErrorQueue({ limit: 10 }), 'GET', '/api/review/errors/queue?limit=10'],
    ['answerErrorCard', (a) => a.answerErrorCard(4, { choice: 2 }), 'POST', '/api/review/errors/4/answer', { response: { choice: 2 } }],
    ['listDecks', (a) => a.listDecks(), 'GET', '/api/vocab/decks'],
    ['listVocabCards', (a) => a.listVocabCards({ deck: 'phrasal-verbs' }), 'GET', '/api/vocab/cards?deck=phrasal-verbs'],
    ['getVocabQueue', (a) => a.getVocabQueue({ deck: 'd', limit: 30, newLimit: 10 }), 'GET', '/api/vocab/queue?deck=d&limit=30&newLimit=10'],
    ['gradeVocabCard', (a) => a.gradeVocabCard('c1', 'good'), 'POST', '/api/vocab/cards/c1/grade', { grade: 'good' }],
    ['getProgressSummary', (a) => a.getProgressSummary({ days: 30 }), 'GET', '/api/progress/summary?days=30'],
    ['getProgressHistory', (a) => a.getProgressHistory({ days: 14 }), 'GET', '/api/progress/history?days=14'],
    ['getGamification', (a) => a.getGamification(), 'GET', '/api/gamification'],
    ['getAlbum', (a) => a.getAlbum(), 'GET', '/api/album'],
    ['markAlbumSeen', (a) => a.markAlbumSeen(), 'POST', '/api/album/seen'],
    ['listXpEvents', (a) => a.listXpEvents({ limit: 30 }), 'GET', '/api/xp/events?limit=30'],
    ['getTodayPlan', (a) => a.getTodayPlan(), 'GET', '/api/plan/today'],
    ['regenerateTodayPlan', (a) => a.regenerateTodayPlan(), 'POST', '/api/plan/today/regenerate'],
    ['getProfile', (a) => a.getProfile(), 'GET', '/api/profile'],
    ['getAiSettings', (a) => a.getAiSettings(), 'GET', '/api/settings/ai'],
    ['saveApiKey', (a) => a.saveApiKey('sk-ant-abc'), 'PUT', '/api/settings/ai/key', { apiKey: 'sk-ant-abc' }],
    ['deleteApiKey', (a) => a.deleteApiKey(), 'DELETE', '/api/settings/ai/key'],
    ['testApiKey', (a) => a.testApiKey(), 'POST', '/api/settings/ai/test'],
    ['listWritingTasks', (a) => a.listWritingTasks(), 'GET', '/api/writing/tasks'],
    ['createWritingSubmission', (a) => a.createWritingSubmission({ taskId: 'w1', examSessionId: 2 }), 'POST', '/api/writing/submissions', { taskId: 'w1', examSessionId: 2 }],
    ['listWritingSubmissions', (a) => a.listWritingSubmissions({ taskId: 'w1' }), 'GET', '/api/writing/submissions?taskId=w1'],
    ['getWritingSubmission', (a) => a.getWritingSubmission(3), 'GET', '/api/writing/submissions/3'],
    ['saveWritingDraft', (a) => a.saveWritingDraft(3, { text: 'Hi', version: 1 }), 'PATCH', '/api/writing/submissions/3', { text: 'Hi', version: 1 }],
    ['submitWriting', (a) => a.submitWriting(3, { version: 2 }), 'POST', '/api/writing/submissions/3/submit', { version: 2 }],
    ['saveWritingSelfAssessment', (a) => a.saveWritingSelfAssessment(3, { content: 4, communicativeAchievement: 3, organisation: 4, language: 3 }), 'PUT', '/api/writing/submissions/3/self-assessment', { content: 4, communicativeAchievement: 3, organisation: 4, language: 3 }],
    ['getModelAnswer', (a) => a.getModelAnswer('w1'), 'GET', '/api/writing/tasks/w1/model-answer'],
    ['requestAiFeedback', (a) => a.requestAiFeedback(3), 'POST', '/api/writing/submissions/3/ai-feedback'],
    ['listSpeakingTasks', (a) => a.listSpeakingTasks(), 'GET', '/api/speaking/tasks'],
    ['listRecordings', (a) => a.listRecordings({ taskId: 's1' }), 'GET', '/api/speaking/recordings?taskId=s1'],
    ['deleteRecording', (a) => a.deleteRecording(8), 'DELETE', '/api/speaking/recordings/8'],
    ['createSpeakingAssessment', (a) => a.createSpeakingAssessment({ taskId: 's1', scores: { grammarVocabulary: 3 } }), 'POST', '/api/speaking/assessments', { taskId: 's1', scores: { grammarVocabulary: 3 } }],
    ['listSpeakingAssessments', (a) => a.listSpeakingAssessments({ examSessionId: 4 }), 'GET', '/api/speaking/assessments?examSessionId=4'],
    ['createExamSession', (a) => a.createExamSession({ examId: 'mock-1', allowPause: true }), 'POST', '/api/exam-sessions', { examId: 'mock-1', allowPause: true }],
    ['listExamSessions', (a) => a.listExamSessions({ examId: 'mock-1', status: 'in_progress' }), 'GET', '/api/exam-sessions?examId=mock-1&status=in_progress'],
    ['getExamSession', (a) => a.getExamSession(6), 'GET', '/api/exam-sessions/6'],
    ['startExamPaper', (a) => a.startExamPaper(6, 'writing', { part2TaskId: 'w2' }), 'POST', '/api/exam-sessions/6/papers/writing/start', { part2TaskId: 'w2' }],
    ['saveExamAnswers', (a) => a.saveExamAnswers(6, [{ questionId: 'q', response: { choice: 0 } }]), 'PUT', '/api/exam-sessions/6/answers', { answers: [{ questionId: 'q', response: { choice: 0 } }] }],
    ['examTimer', (a) => a.examTimer(6, 'heartbeat'), 'POST', '/api/exam-sessions/6/timer', { action: 'heartbeat' }],
    ['submitExamPaper', (a) => a.submitExamPaper(6, 'rue'), 'POST', '/api/exam-sessions/6/papers/rue/submit'],
    ['abandonExamSession', (a) => a.abandonExamSession(6), 'POST', '/api/exam-sessions/6/abandon'],
    ['getExamReport', (a) => a.getExamReport(6), 'GET', '/api/exam-sessions/6/report'],
    ['getLegacyStatus', (a) => a.getLegacyStatus(), 'GET', '/api/migration/legacy'],
    ['importLegacyState', (a) => a.importLegacyState({ streak: 3 }), 'POST', '/api/migration/legacy', { sourceKey: 'b2prep_state_v2', state: { streak: 3 } }],
    ['reportClientError', (a) => a.reportClientError({ message: 'boom', route: '/x' }), 'POST', '/api/client-errors', { message: 'boom', route: '/x' }],
  ];

  it.each(cases)('%s', async (_label, call, method, url, body) => {
    const { api, last } = setup(json({}));
    await call(api);
    expect(last().init.method).toBe(method);
    expect(last().url).toBe(url);
    if (body !== undefined) expect(JSON.parse(last().init.body)).toEqual(body);
    else expect(last().init.body).toBeUndefined();
  });

  it('exposes every method named in ARCHITECTURE §8.5', () => {
    const api = createApiClient({ fetchImpl: fakeFetch(json({})) });
    const names = `getHealth getCatalog listTasks getTask listTheory getTheory markTheoryRead listExams getExam search createPracticeSession submitAnswers finishPracticeSession acceptAttempt flagContent getReviewSummary getErrorQueue answerErrorCard listDecks listVocabCards getVocabQueue gradeVocabCard getProgressSummary getProgressHistory getGamification getAlbum markAlbumSeen listXpEvents getTodayPlan regenerateTodayPlan getProfile updateProfile getAiSettings saveApiKey deleteApiKey testApiKey listWritingTasks createWritingSubmission listWritingSubmissions getWritingSubmission saveWritingDraft submitWriting saveWritingSelfAssessment getModelAnswer requestAiFeedback listSpeakingTasks uploadRecording listRecordings deleteRecording createSpeakingAssessment listSpeakingAssessments createExamSession listExamSessions getExamSession startExamPaper saveExamAnswers examTimer submitExamPaper abandonExamSession getExamReport getLegacyStatus importLegacyState reportClientError`.split(' ');
    for (const name of names) expect(typeof api[name], name).toBe('function');
  });
});

describe('audio upload', () => {
  it('sends the Blob untouched with its own Content-Type and metadata in the query', async () => {
    const { api, last } = setup(json({ recording: { id: 1 }, rewards: null }, 201));
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm' });
    await api.uploadRecording({ taskId: 's1', part: 2, promptIndex: 0, durationMs: 41000, examSessionId: undefined }, blob);
    expect(last().url).toBe('/api/speaking/recordings?taskId=s1&part=2&promptIndex=0&durationMs=41000');
    expect(last().init.method).toBe('POST');
    expect(last().init.body).toBe(blob);
    expect(last().init.headers['Content-Type']).toBe('audio/webm');
  });

  it('strips codec parameters the server does not accept in a whitelist match', async () => {
    const { api, last } = setup(json({}, 201));
    const blob = new Blob(['x'], { type: 'audio/webm;codecs=opus' });
    await api.uploadRecording({ taskId: 's1', part: 1, durationMs: 1000 }, blob);
    expect(last().init.headers['Content-Type']).toBe('audio/webm');
  });

  it('builds the audio URL without a request', () => {
    const api = createApiClient({ fetchImpl: fakeFetch(json({})) });
    expect(api.recordingAudioUrl(12)).toBe('/api/speaking/recordings/12/audio');
  });
});

describe('exam timer heartbeat on pagehide', () => {
  it('uses keepalive when asked', async () => {
    const { api, last } = setup(json({ timer: {} }));
    await api.examTimer(6, 'heartbeat', { keepalive: true });
    expect(last().init.keepalive).toBe(true);
    await api.examTimer(6, 'heartbeat');
    expect(last().init.keepalive).toBeUndefined();
  });
});
