import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { loggerOptions } from '../../src/http/app.js';
import { AiError } from '../../src/domain/errors.js';
import { makeApp } from './helpers.js';

const KEY = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz';
const SCORES5 = { grammarVocabulary: 5, discourseManagement: 5, pronunciation: 5, interactiveCommunication: 5, globalAchievement: 5 };
const WORDS = Array.from({ length: 150 }, (_, i) => `word${i}`).join(' ');
const put = (ctx, url, payload) => ctx.call('PUT', url, { payload });
const patch = (ctx, url, payload) => ctx.call('PATCH', url, { payload });

describe('catalogue and content', () => {
  it('reports health', async () => {
    const { get } = await makeApp();
    const body = (await get('/api/health')).json();
    expect(body).toMatchObject({ status: 'ok', app: 'learnish', version: '2.1.0', sqliteDriver: 'fake', lastBackupDay: null, aiFake: false, content: { ok: true, errorCount: 0 } });
  });

  it('serves the catalogue, task lists and a public task', async () => {
    const { get } = await makeApp();
    expect((await get('/api/catalog')).json().papers).toHaveLength(4);
    expect((await get('/api/tasks?type=rue.p2')).json().items).toHaveLength(1);
    expect((await get('/api/tasks?paper=writing&pool=practice')).json().items).toHaveLength(2);
    expect((await get('/api/tasks/rue-p2-001')).json().task.questions[0].id).toBe('rue-p2-001.1');
    expect((await get('/api/tasks/nope')).statusCode).toBe(404);
  });

  it('validates query strings and parameters with the error envelope', async () => {
    const { get } = await makeApp();
    for (const url of ['/api/tasks?type=bogus', '/api/tasks?pool=all', '/api/tasks?extra=1', '/api/tasks/UPPER', '/api/search?q=a', '/api/search?q=ok&limit=99', '/api/search']) {
      const response = await get(url);
      expect(response.statusCode, url).toBe(400);
      expect(response.json().error.code).toBe('VALIDATION_ERROR');
    }
    expect((await get('/api/tasks?type=bogus')).json().error.details.errors[0]).toHaveProperty('message');
  });

  it('serves theory, reads it once, exams and search', async () => {
    const { get, post } = await makeApp();
    expect((await get('/api/theory')).json().items).toHaveLength(2);
    expect((await get('/api/theory/grammar-conditionals')).json().topic.id).toBe('grammar-conditionals');
    const first = await post('/api/theory/grammar-conditionals/read');
    expect(first.statusCode).toBe(200);
    expect(first.json().rewards.items.some((i) => i.source === 'theory_read')).toBe(true);
    expect((await get('/api/exams')).json().items[0].id).toBe('mock-1');
    expect((await get('/api/exams/mock-1')).json().exam.papers).toHaveLength(4);
    expect((await get('/api/exams/nope')).statusCode).toBe(404);
    const found = (await get('/api/search?q=conditionals&limit=5')).json();
    expect(found.groups.length).toBeGreaterThan(0);
  });

  it('survives hostile search queries', async () => {
    const { get } = await makeApp();
    for (const q of ['"', 'NEAR(a b)', 'a*', 'a OR b', "' OR 1=1 --", '<script>', 'a" b', '^^^']) {
      const response = await get(`/api/search?q=${encodeURIComponent(q.length < 2 ? `${q}${q}` : q)}`);
      expect(response.statusCode, q).toBe(200);
    }
  });
});

describe('practice and review', () => {
  async function openSession(ctx, taskId = 'rue-p2-001', mode = 'practice') {
    const response = await ctx.post('/api/practice/sessions', { taskId, mode });
    expect(response.statusCode).toBe(201);
    return response.json().session;
  }

  it('runs a session from the first answer to the sticker', async () => {
    const ctx = await makeApp();
    const session = await openSession(ctx);
    const answers = ['to', 'since', 'how', 'that', 'any', 'for', 'despite', 'whose'].map((text, i) => ({ questionId: `rue-p2-001.${i + 1}`, response: { text } }));
    const graded = await ctx.post(`/api/practice/sessions/${session.id}/answers`, { answers });
    expect(graded.statusCode).toBe(200);
    expect(graded.json().results.every((r) => r.correct)).toBe(true);
    expect((await ctx.post(`/api/practice/sessions/${session.id}/answers`, { answers: [answers[0]] })).json().error.code).toBe('ALREADY_ANSWERED');
    const done = await ctx.post(`/api/practice/sessions/${session.id}/finish`);
    expect(done.json().rewards.sticker.taskId).toBe('rue-p2-001');
    expect((await ctx.post(`/api/practice/sessions/${session.id}/finish`)).json().error.code).toBe('SESSION_FINISHED');
  });

  describe('reading evidence', () => {
    const hasKey = (value, name) => (value && typeof value === 'object' ? Object.entries(value).some(([key, inner]) => key === name || hasKey(inner, name)) : false);

    it('is not in the task, at any depth, for any reading part', async () => {
      const ctx = await makeApp();
      for (const id of ['rue-p5-001', 'rue-p7-001', 'rue-p2-001']) {
        const response = await ctx.get(`/api/tasks/${id}`);
        expect(response.statusCode).toBe(200);
        expect(hasKey(response.json(), 'evidence'), id).toBe(false);
      }
    });

    it('arrives with the graded answer of Part 5 and only then', async () => {
      const ctx = await makeApp();
      const session = await openSession(ctx, 'rue-p5-001');
      expect(hasKey(session, 'evidence')).toBe(false);
      const graded = await ctx.post(`/api/practice/sessions/${session.id}/answers`, { answers: [{ questionId: 'rue-p5-001.1', response: { choice: 3 } }] });
      expect(graded.statusCode).toBe(200);
      expect(graded.json().results[0]).toMatchObject({ correct: false, evidence: 'She trained as an accountant' });
    });

    it('is left out of the answers of the other parts', async () => {
      const ctx = await makeApp();
      const session = await openSession(ctx);
      const graded = await ctx.post(`/api/practice/sessions/${session.id}/answers`, { answers: [{ questionId: 'rue-p2-001.1', response: { text: 'to' } }] });
      expect(hasKey(graded.json(), 'evidence')).toBe(false);
    });
  });

  it('rejects malformed bodies', async () => {
    const ctx = await makeApp();
    const session = await openSession(ctx);
    const url = `/api/practice/sessions/${session.id}/answers`;
    for (const payload of [{}, { answers: [] }, { answers: [{ questionId: 'rue-p2-001.1' }] }, { answers: [{ questionId: 'rue-p2-001.1', response: { text: 'x', extra: 1 } }] }, { answers: [{ questionId: 'BAD', response: { text: 'x' } }] }, { answers: [{ questionId: 'rue-p2-001.1', response: { text: 'x' } }], extra: true }, { answers: Array.from({ length: 21 }, () => ({ questionId: 'rue-p2-001.1', response: { text: 'x' } })) }]) {
      expect((await ctx.post(url, payload)).statusCode, JSON.stringify(payload).slice(0, 60)).toBe(400);
    }
    expect((await ctx.post('/api/practice/sessions', { taskId: 'rue-p2-001', mode: 'exam' })).statusCode).toBe(400);
    expect((await ctx.post('/api/practice/sessions', { taskId: 'writing-p1-001', mode: 'practice' })).statusCode).toBe(400);
    expect((await ctx.post('/api/practice/sessions', { taskId: 'nope', mode: 'practice' })).statusCode).toBe(404);
    expect((await ctx.post('/api/practice/sessions/abc/finish')).statusCode).toBe(400);
  });

  it('accepts "mine is valid", flags content and reviews errors', async () => {
    const ctx = await makeApp();
    const session = await openSession(ctx);
    const graded = await ctx.post(`/api/practice/sessions/${session.id}/answers`, { answers: [{ questionId: 'rue-p2-001.2', response: { text: 'ever' } }] });
    const [result] = graded.json().results;
    expect(result.canAccept).toBe(true);
    const accepted = await ctx.post(`/api/practice/attempts/${result.attemptId}/accept`);
    expect(accepted.json().result).toMatchObject({ score: 1, correct: true });
    expect((await ctx.post(`/api/practice/attempts/${result.attemptId}/accept`)).statusCode).toBe(409);
    const flag = await ctx.post('/api/content-flags', { taskId: 'rue-p2-001', questionId: 'rue-p2-001.1', note: 'Mal' });
    expect(flag.statusCode).toBe(201);
    expect(flag.json().id).toBeGreaterThan(0);
    expect((await ctx.post('/api/content-flags', { taskId: 'rue-p2-001', note: 'x'.repeat(501) })).statusCode).toBe(400);

    const failing = await openSession(ctx);
    await ctx.post(`/api/practice/sessions/${failing.id}/answers`, { answers: [{ questionId: 'rue-p2-001.3', response: { text: 'wrong' } }] });
    ctx.env.clock.advanceDays(1);
    expect((await ctx.get('/api/review/summary')).json().errors.due).toBe(1);
    const queue = (await ctx.get('/api/review/errors/queue?limit=5')).json().items;
    expect(queue).toHaveLength(1);
    const answered = await ctx.post(`/api/review/errors/${queue[0].cardId}/answer`, { response: { text: 'how' } });
    expect(answered.json().card).toMatchObject({ box: 2, retired: false });
    expect((await ctx.get('/api/review/errors/queue?limit=0')).statusCode).toBe(400);
    expect((await ctx.post('/api/review/errors/999/answer', { response: { text: 'a' } })).statusCode).toBe(404);
  });

  it('serves vocabulary', async () => {
    const ctx = await makeApp();
    expect((await ctx.get('/api/vocab/decks')).json().items[0]).toMatchObject({ deck: 'phrasal-verbs', total: 5 });
    expect((await ctx.get('/api/vocab/cards?deck=phrasal-verbs')).json().items).toHaveLength(5);
    expect((await ctx.get('/api/vocab/queue?limit=3&newLimit=2')).json().items).toHaveLength(2);
    const graded = await ctx.post('/api/vocab/cards/pv-001/grade', { grade: 'good' });
    expect(graded.json().srs).toEqual({ box: 2, dueDay: '2026-11-08' });
    expect((await ctx.post('/api/vocab/cards/pv-001/grade', { grade: 'meh' })).statusCode).toBe(400);
    expect((await ctx.post('/api/vocab/cards/xx-001/grade', { grade: 'good' })).statusCode).toBe(400);
    expect((await ctx.post('/api/vocab/cards/pv-099/grade', { grade: 'good' })).statusCode).toBe(404);
    expect((await ctx.get('/api/vocab/queue?newLimit=21')).statusCode).toBe(400);
  });
});

describe('progress, gamification and plan', () => {
  it('serves the dashboards', async () => {
    const ctx = await makeApp();
    expect((await ctx.get('/api/progress/summary')).json().components).toHaveLength(5);
    expect((await ctx.get('/api/progress/summary?days=30')).json().windowDays).toBe(30);
    expect((await ctx.get('/api/progress/history')).json().days).toHaveLength(30);
    expect((await ctx.get('/api/progress/history?days=366')).statusCode).toBe(400);
    expect((await ctx.get('/api/gamification')).json().levels).toHaveLength(20);
    expect((await ctx.get('/api/album')).json().total).toBe(19);
    const seen = await ctx.post('/api/album/seen');
    expect(seen.json().albumSeenAt).toBe(ctx.env.clock.now());
    expect((await ctx.get('/api/xp/events?limit=10')).json().items).toEqual([]);
    expect((await ctx.get('/api/plan/today')).json().items.length).toBeGreaterThan(0);
    expect((await ctx.post('/api/plan/today/regenerate')).statusCode).toBe(200);
  });
});

describe('profile and settings', () => {
  it('reads and patches the profile', async () => {
    const ctx = await makeApp();
    expect((await ctx.get('/api/profile')).json()).toMatchObject({
      dailyGoalXp: 50, confetti: true, aiConsent: false, readingSize: 'm', contrast: 'system', sounds: false, reminderEnabled: false, reminderTime: '19:00',
      speechConsent: false, tourDone: false, targetScale: 160, weeklySeenWeek: null,
    });
    const v21 = await patch(ctx, '/api/profile', { readingSize: 'l', contrast: 'more', sounds: true, reminderEnabled: true, reminderTime: '08:30', speechConsent: true, tourDone: true, targetScale: 173, weeklySeenWeek: '2026-11-02' });
    expect(v21.statusCode).toBe(200);
    expect(v21.json()).toMatchObject({ readingSize: 'l', contrast: 'more', sounds: true, reminderEnabled: true, reminderTime: '08:30', speechConsent: true, tourDone: true, targetScale: 173, weeklySeenWeek: '2026-11-02' });
    for (const bad of [{ readingSize: 'xxl' }, { contrast: 'low' }, { sounds: 'on' }, { reminderTime: '24:00' }, { reminderTime: '7:00' }, { targetScale: 170 }, { weeklySeenWeek: '2026-11-03' }, { weeklySeenWeek: '2026-11-09' }, { speechConsent: 'perhaps' }, { tourDone: 'yes' }, { extra: 1 }]) {
      expect((await patch(ctx, '/api/profile', bad)).statusCode, JSON.stringify(bad)).toBe(400);
    }
    expect((await patch(ctx, '/api/profile', { weeklySeenWeek: null })).json().weeklySeenWeek).toBeNull();
    const updated = await patch(ctx, '/api/profile', { name: 'Ana', dailyGoalXp: 80, confetti: false, examDate: '2027-03-01' });
    expect(updated.json()).toMatchObject({ name: 'Ana', dailyGoalXp: 80, confetti: false, examDate: '2027-03-01' });
    expect((await patch(ctx, '/api/profile', { examDate: null })).json().examDate).toBeNull();
    for (const bad of [{ dailyGoalXp: 55 }, { dailyGoalXp: 500 }, { theme: 'blue' }, { name: 'x'.repeat(61) }, { unknown: 1 }, { examDate: '2027-02-30' }]) {
      expect((await patch(ctx, '/api/profile', bad)).statusCode, JSON.stringify(bad)).toBe(400);
    }
  });

  it('shows the AI features, where the key is kept and the spend of the day', async () => {
    const ctx = await makeApp();
    await put(ctx, '/api/settings/ai/key', { apiKey: KEY });
    const settings = (await ctx.get('/api/settings/ai')).json();
    expect(settings.features.map((f) => f.id)).toEqual(['writing', 'explain', 'generate', 'speaking']);
    expect(settings).toMatchObject({ keyStorage: 'plain', keyReadable: true, spentTodayUsd: 0, dailyLimit: 20 });
  });

  it('never returns the API key', async () => {
    const ctx = await makeApp();
    const saved = await put(ctx, '/api/settings/ai/key', { apiKey: KEY });
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toMatchObject({ configured: true, maskedKey: 'sk-ant-…wxyz' });
    const everything = [
      saved.body,
      (await ctx.get('/api/settings/ai')).body,
      (await ctx.post('/api/settings/ai/test')).body,
      (await ctx.get('/api/profile')).body,
      (await ctx.get('/api/health')).body,
      (await ctx.get('/api/gamification')).body,
      (await put(ctx, '/api/settings/ai/key', { apiKey: 'nope' })).body,
    ];
    for (const body of everything) expect(body).not.toContain(KEY);
    expect((await ctx.call('DELETE', '/api/settings/ai/key')).statusCode).toBe(204);
    expect((await ctx.get('/api/settings/ai')).json().configured).toBe(false);
    expect((await put(ctx, '/api/settings/ai/key', { apiKey: '' })).statusCode).toBe(400);
    expect((await put(ctx, '/api/settings/ai/key', { apiKey: 'x'.repeat(301) })).statusCode).toBe(400);
  });

  it('tests the key', async () => {
    const ctx = await makeApp();
    expect((await ctx.post('/api/settings/ai/test')).json().ok).toBe(false);
    await put(ctx, '/api/settings/ai/key', { apiKey: KEY });
    expect((await ctx.post('/api/settings/ai/test')).json()).toEqual({ ok: true });
  });

  it('redacts the key in the server log and logs no bodies', async () => {
    let output = '';
    const stream = new Writable({ write(chunk, _enc, done) { output += chunk.toString(); done(); } });
    const ctx = await makeApp({ logger: loggerOptions({ level: 'trace', stream }) });
    await put(ctx, '/api/settings/ai/key', { apiKey: KEY });
    await ctx.post('/api/client-errors', { message: 'oops secret-body-text' });
    await ctx.get('/api/boom-not-found');
    expect(output.length).toBeGreaterThan(0);
    expect(output).not.toContain(KEY);
    expect(output).not.toContain('secret-body-text');
  });
});

describe('Writing', () => {
  it('drafts, submits, assesses and unlocks the model answer', async () => {
    const ctx = await makeApp();
    const created = await ctx.post('/api/writing/submissions', { taskId: 'writing-p1-001' });
    expect(created.statusCode).toBe(201);
    const { submission } = created.json();
    expect((await ctx.post('/api/writing/submissions', { taskId: 'writing-p1-001' })).statusCode).toBe(200);
    expect((await ctx.get('/api/writing/tasks')).json().items[0].status).toBe('draft');
    expect((await ctx.get(`/api/writing/tasks/writing-p1-001/model-answer`)).json().error.code).toBe('MODEL_ANSWER_LOCKED');
    const saved = await patch(ctx, `/api/writing/submissions/${submission.id}`, { text: WORDS, version: 1 });
    expect(saved.json().submission.version).toBe(2);
    expect((await patch(ctx, `/api/writing/submissions/${submission.id}`, { text: 'old', version: 1 })).json().error.code).toBe('STALE_DRAFT');
    const submitted = await ctx.post(`/api/writing/submissions/${submission.id}/submit`, { version: 2 });
    expect(submitted.json().submission.status).toBe('submitted');
    const assessed = await put(ctx, `/api/writing/submissions/${submission.id}/self-assessment`, { content: 4, communicativeAchievement: 4, organisation: 3, language: 3 });
    expect(assessed.json().submission.selfTotal).toBe(14);
    expect((await put(ctx, `/api/writing/submissions/${submission.id}/self-assessment`, { content: 6, communicativeAchievement: 4, organisation: 3, language: 3 })).statusCode).toBe(400);
    expect((await ctx.get('/api/writing/tasks/writing-p1-001/model-answer')).json().text).toMatch(/^Many people/);
    expect((await ctx.get(`/api/writing/submissions/${submission.id}`)).json().submission.text).toBe(WORDS);
    expect((await ctx.get('/api/writing/submissions?taskId=writing-p1-001')).json().items[0]).not.toHaveProperty('text');
    expect((await ctx.get('/api/writing/submissions/999')).statusCode).toBe(404);
    expect((await patch(ctx, `/api/writing/submissions/${submission.id}`, { text: 'x'.repeat(10001), version: 3 })).statusCode).toBe(400);
  });

  it('asks Claude for feedback once the key and consent exist', async () => {
    const ctx = await makeApp();
    const { submission } = (await ctx.post('/api/writing/submissions', { taskId: 'writing-p1-001' })).json();
    await patch(ctx, `/api/writing/submissions/${submission.id}`, { text: WORDS, version: 1 });
    await ctx.post(`/api/writing/submissions/${submission.id}/submit`, { version: 2 });
    const url = `/api/writing/submissions/${submission.id}/ai-feedback`;
    expect((await ctx.post(url)).json().error.code).toBe('AI_KEY_MISSING');
    await put(ctx, '/api/settings/ai/key', { apiKey: KEY });
    expect((await ctx.post(url)).json().error.code).toBe('AI_CONSENT_REQUIRED');
    await patch(ctx, '/api/profile', { aiConsent: true });
    ctx.env.ai.next(new AiError('AI_BILLING'));
    const billing = await ctx.post(url);
    expect(billing.statusCode).toBe(422);
    expect(billing.json().error.code).toBe('AI_BILLING');
    ctx.env.ai.next(new AiError('AI_RATE_LIMITED', { retryAfterSeconds: 20 }));
    const limited = await ctx.post(url);
    expect(limited.statusCode).toBe(503);
    expect(limited.json().error.details).toEqual({ retryAfterSeconds: 20 });
    const ok = await ctx.post(url);
    expect(ok.statusCode).toBe(200);
    expect(ok.json().submission.ai.status).toBe('done');
    expect(ok.body).not.toContain(KEY);
  });
});

describe('Speaking', () => {
  const upload = (ctx, data = Buffer.from('audio-bytes'), type = 'audio/webm', query = 'taskId=speaking-p1-001&part=1&durationMs=20000') =>
    ctx.call('POST', `/api/speaking/recordings?${query}`, { payload: data, headers: { 'content-type': type } });

  it('stores a recording, streams it with ranges and deletes it', async () => {
    const ctx = await makeApp();
    const created = await upload(ctx, Buffer.from('0123456789'), 'audio/webm;codecs=opus');
    expect(created.statusCode).toBe(201);
    const { recording, rewards } = created.json();
    expect(recording).toMatchObject({ taskId: 'speaking-p1-001', sizeBytes: 10, url: `/api/speaking/recordings/${recording.id}/audio` });
    expect(rewards.badgesUnlocked.map((b) => b.id)).toContain('brave-voice');

    const full = await ctx.get(recording.url);
    expect(full.statusCode).toBe(200);
    expect(full.headers['content-type']).toBe('audio/webm');
    expect(full.headers['accept-ranges']).toBe('bytes');
    expect(full.body).toBe('0123456789');
    const part = await ctx.get(recording.url, { headers: { range: 'bytes=2-5' } });
    expect(part.statusCode).toBe(206);
    expect(part.headers['content-range']).toBe('bytes 2-5/10');
    expect(part.body).toBe('2345');
    expect((await ctx.get(recording.url, { headers: { range: 'bytes=7-' } })).body).toBe('789');
    expect((await ctx.get(recording.url, { headers: { range: 'bytes=-3' } })).body).toBe('789');
    const unsatisfiable = await ctx.get(recording.url, { headers: { range: 'bytes=50-60' } });
    expect(unsatisfiable.statusCode).toBe(416);
    expect(unsatisfiable.headers['content-range']).toBe('bytes */10');

    expect((await ctx.get('/api/speaking/recordings?taskId=speaking-p1-001')).json().items).toHaveLength(1);
    expect((await ctx.call('DELETE', `/api/speaking/recordings/${recording.id}`)).statusCode).toBe(204);
    expect((await ctx.get(recording.url)).statusCode).toBe(404);
  });

  it('refuses big files, wrong types and bad queries', async () => {
    const ctx = await makeApp();
    const big = await upload(ctx, Buffer.alloc(11 * 1024 * 1024));
    expect(big.statusCode).toBe(413);
    expect(big.json().error.code).toBe('PAYLOAD_TOO_LARGE');
    expect((await upload(ctx, Buffer.from('x'), 'audio/wav')).statusCode).toBe(415);
    expect((await upload(ctx, Buffer.from('x'), 'text/plain')).statusCode).toBe(415);
    expect((await upload(ctx, Buffer.from('x'), 'audio/webm', 'taskId=speaking-p1-001&part=9&durationMs=1')).statusCode).toBe(400);
    expect((await upload(ctx, Buffer.from('x'), 'audio/webm', 'taskId=speaking-p1-001&part=1&durationMs=300001')).statusCode).toBe(400);
    expect((await upload(ctx, Buffer.from('x'), 'audio/webm', 'taskId=../../etc/passwd&part=1&durationMs=1')).statusCode).toBe(400);
    expect((await upload(ctx, Buffer.from('x'), 'audio/webm', 'taskId=rue-p2-001&part=1&durationMs=1')).statusCode).toBe(404);
    expect((await upload(ctx, Buffer.alloc(0))).statusCode).toBe(400);
    expect(ctx.env.adapters.speaking.countRecordings()).toBe(0);
  });

  it('files are named by the server, never by the client', async () => {
    const ctx = await makeApp();
    await upload(ctx);
    expect([...ctx.env.storage.files.keys()]).toEqual(['1.webm']);
  });

  it('stores self-assessments', async () => {
    const ctx = await makeApp();
    const created = await ctx.post('/api/speaking/assessments', { taskId: 'speaking-p1-001', scores: SCORES5, notes: 'bien' });
    expect(created.statusCode).toBe(201);
    expect(created.json().assessment).toMatchObject({ rawTotal: 60, isFirst: true });
    expect((await ctx.get('/api/speaking/assessments?taskId=speaking-p1-001')).json().items).toHaveLength(1);
    expect((await ctx.get('/api/speaking/tasks')).json().items[0].status).toBe('done');
    expect((await ctx.post('/api/speaking/assessments', { taskId: 'speaking-p1-001', scores: { ...SCORES5, pronunciation: 7 } })).statusCode).toBe(400);
    expect((await ctx.post('/api/speaking/assessments', { scores: SCORES5 })).statusCode).toBe(400);
  });
});

describe('mock exams', () => {
  it('runs a session through its endpoints', async () => {
    const ctx = await makeApp();
    const created = await ctx.post('/api/exam-sessions', { examId: 'mock-1', allowPause: true });
    expect(created.statusCode).toBe(201);
    const id = created.json().session.id;
    const resumed = await ctx.post('/api/exam-sessions', { examId: 'mock-1', allowPause: true });
    expect(resumed.statusCode).toBe(200);
    expect(resumed.json()).toMatchObject({ resumed: true, session: { id } });
    expect((await ctx.get(`/api/exam-sessions?examId=mock-1&status=in_progress`)).json().items).toHaveLength(1);

    expect((await ctx.post(`/api/exam-sessions/${id}/papers/listening/start`)).json().error.code).toBe('CONFLICT');
    expect((await ctx.post(`/api/exam-sessions/${id}/papers/rue/start`)).statusCode).toBe(200);
    expect((await put(ctx, `/api/exam-sessions/${id}/answers`, { answers: [{ questionId: 'mock1-rue-p2.1', response: { text: 'to' } }] })).json()).toEqual({ saved: 1 });
    expect((await ctx.post(`/api/exam-sessions/${id}/timer`, { action: 'heartbeat' })).json().timer.running).toBe(true);
    expect((await ctx.post(`/api/exam-sessions/${id}/timer`, { action: 'pause' })).json().timer.running).toBe(false);
    expect((await ctx.post(`/api/exam-sessions/${id}/timer`, { action: 'dance' })).statusCode).toBe(400);
    expect((await ctx.post(`/api/exam-sessions/${id}/timer`, { action: 'settle' })).json().timer).toMatchObject({ running: false });
    expect((await ctx.post(`/api/exam-sessions/${id}/papers/rue/start`)).statusCode).toBe(200);
    const submitted = await ctx.post(`/api/exam-sessions/${id}/papers/rue/submit`);
    expect(submitted.json().paperResult.status).toBe('scored');
    expect((await ctx.get(`/api/exam-sessions/${id}`)).json().session.papers[0].status).toBe('submitted');
    expect((await ctx.get(`/api/exam-sessions/${id}/report`)).json().components.map((c) => c.id)).toEqual(['reading', 'use-of-english']);
    expect((await ctx.post(`/api/exam-sessions/${id}/abandon`)).json().session.status).toBe('abandoned');
    expect((await ctx.post(`/api/exam-sessions/${id}/papers/bogus/start`)).statusCode).toBe(400);
    expect((await ctx.get('/api/exam-sessions/999')).statusCode).toBe(404);
    expect((await ctx.post('/api/exam-sessions', { examId: 'nope', allowPause: false })).statusCode).toBe(404);
    expect((await ctx.post('/api/exam-sessions', { examId: 'mock-1' })).statusCode).toBe(400);
  });
});

describe('migration and client errors', () => {
  it('imports the old state once', async () => {
    const ctx = await makeApp();
    expect((await ctx.get('/api/migration/legacy')).json()).toEqual({ status: 'pending' });
    const state = { examDate: '2027-02-10', streak: 2, lastStudyDate: '2026-11-04' };
    const first = await ctx.post('/api/migration/legacy', { sourceKey: 'b2prep_state_v2', state });
    expect(first.json()).toMatchObject({ status: 'imported', summary: { studyDaysImported: 2 } });
    expect((await ctx.post('/api/migration/legacy', { sourceKey: 'b2prep_state_v2', state })).json().status).toBe('already_imported');
    expect((await ctx.get('/api/migration/legacy')).json().status).toBe('imported');
    expect((await ctx.post('/api/migration/legacy', { sourceKey: 'other', state: {} })).statusCode).toBe(400);
  });

  it('accepts a null state', async () => {
    const ctx = await makeApp();
    expect((await ctx.post('/api/migration/legacy', { sourceKey: 'b2prep_state_v2', state: null })).json().status).toBe('nothing_to_import');
  });

  it('logs client errors and limits them', async () => {
    const ctx = await makeApp();
    expect((await ctx.post('/api/client-errors', { message: 'boom', route: '/home' })).statusCode).toBe(204);
    expect(ctx.env.errorLog.entries).toHaveLength(1);
    expect((await ctx.post('/api/client-errors', { message: 'x'.repeat(2001) })).statusCode).toBe(400);
    expect((await ctx.post('/api/client-errors', {})).statusCode).toBe(400);
    for (let i = 1; i < 50; i += 1) await ctx.post('/api/client-errors', { message: `e${i}` });
    const limited = await ctx.post('/api/client-errors', { message: 'one more' });
    expect(limited.statusCode).toBe(429);
    expect(limited.json().error.code).toBe('TOO_MANY_REQUESTS');
  });
});
