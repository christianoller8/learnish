// REST routes of the AI study features (MEJORAS §2.6): explanations, generated exercises and Speaking feedback.
import { describe, expect, it } from 'vitest';
import { SAMPLE_SPEAKING_FEEDBACK } from '../../src/adapters/anthropic/fake.js';
import { sampleDraft } from '../../src/adapters/anthropic/fake-drafts.js';
import { AiError } from '../../src/domain/errors.js';
import { EXPLANATION, KEY, wrongAttempt } from '../services/ai-helpers.js';
import { makeApp } from './helpers.js';

const words = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');

/** An app with the key, the AI consent and the speech consent saved. */
async function aiApp({ key = true, consent = true } = {}) {
  const ctx = await makeApp();
  const now = ctx.env.clock.now();
  if (key) ctx.env.adapters.secrets.setApiKey(KEY, now);
  ctx.env.adapters.profile.update({ ...(consent ? { aiConsentAt: now } : {}), speechConsentAt: now }, now);
  return ctx;
}

const put = (ctx, url, payload, options) => ctx.call('PUT', url, { payload, ...options });
const patch = (ctx, url, payload, options) => ctx.call('PATCH', url, { payload, ...options });
const del = (ctx, url, options) => ctx.call('DELETE', url, options);

async function recordingWithTranscript(ctx, count = 25) {
  const { recording } = await ctx.env.services.speaking.uploadRecording({ taskId: 'speaking-p2-001', part: 2, promptIndex: 0, durationMs: 30_000, mimeType: 'audio/webm', data: Buffer.from('abc') });
  ctx.env.services.aiStudy.saveTranscript(recording.id, { text: words(count), lang: 'en-GB', engine: 'manual', edited: true, confidence: null });
  return recording;
}

describe('POST /api/practice/attempts/:attemptId/explanation', () => {
  it('answers 200 with the explanation, then the cached one', async () => {
    const ctx = await aiApp();
    const attemptId = wrongAttempt(ctx.env);
    ctx.env.ai.nextExplain(EXPLANATION);
    const first = await ctx.post(`/api/practice/attempts/${attemptId}/explanation`);
    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual({ explanation: { attemptId, questionId: 'rue-p2-001.1', model: 'claude-haiku-5-5', cached: false, ...EXPLANATION, createdAt: expect.any(Number) } });
    const second = await ctx.post(`/api/practice/attempts/${attemptId}/explanation`);
    expect(second.json().explanation.cached).toBe(true);
    expect(ctx.env.ai.explainCalls).toHaveLength(1);
  });

  it.each([
    ['an unknown attempt', () => '/api/practice/attempts/999/explanation', 404, 'NOT_FOUND'],
    ['a bad id', () => '/api/practice/attempts/abc/explanation', 400, 'VALIDATION_ERROR'],
  ])('answers the error envelope for %s', async (_label, url, status, code) => {
    const ctx = await aiApp();
    const response = await ctx.post(url());
    expect(response.statusCode).toBe(status);
    expect(response.json().error.code).toBe(code);
  });

  it('answers 409 NOT_WRONG for a correct answer, 409 AI_KEY_MISSING without a key and 429 at the limit', async () => {
    const ctx = await aiApp({ key: false });
    const attemptId = wrongAttempt(ctx.env);
    const missing = await ctx.post(`/api/practice/attempts/${attemptId}/explanation`);
    expect([missing.statusCode, missing.json().error.code]).toEqual([409, 'AI_KEY_MISSING']);

    const right = await aiApp();
    const session = right.env.services.practice.createSession({ taskId: 'rue-p2-001', mode: 'practice' }).session;
    const { results } = right.env.services.practice.submitAnswers(session.id, [{ questionId: 'rue-p2-001.1', response: { text: 'to' } }]);
    const notWrong = await right.post(`/api/practice/attempts/${results[0].attemptId}/explanation`);
    expect([notWrong.statusCode, notWrong.json().error]).toEqual([409, { code: 'NOT_WRONG', message: 'Esta respuesta ya es correcta.', details: {} }]);

    const full = await aiApp();
    const wrong = wrongAttempt(full.env);
    for (let i = 0; i < 30; i += 1) full.env.adapters.aiUsage.insertCall({ feature: 'explain', dayKey: '2026-11-05', model: 'claude-haiku-5-5', requestedAt: full.env.clock.now() });
    const limit = await full.post(`/api/practice/attempts/${wrong}/explanation`);
    expect([limit.statusCode, limit.json().error.code]).toEqual([429, 'AI_DAILY_LIMIT']);
  });

  it('passes the retry delay of a rate limit', async () => {
    const ctx = await aiApp();
    const attemptId = wrongAttempt(ctx.env);
    ctx.env.ai.nextExplain(new AiError('AI_RATE_LIMITED', { retryAfterSeconds: 30 }));
    const response = await ctx.post(`/api/practice/attempts/${attemptId}/explanation`);
    expect(response.statusCode).toBe(503);
    expect(response.json().error).toMatchObject({ code: 'AI_RATE_LIMITED', details: { retryAfterSeconds: 30 } });
  });
});

describe('generated exercises', () => {
  it('POST /api/generated answers 201 with the summary of the task', async () => {
    const ctx = await aiApp();
    ctx.env.ai.nextGenerate(sampleDraft('rue.p2'));
    const response = await ctx.post('/api/generated', { type: 'rue.p2' });
    expect(response.statusCode).toBe(201);
    expect(response.json().task).toMatchObject({ id: 'rue-p2-ai-0001', type: 'rue.p2', status: 'active', questionCount: 8 });
  });

  it('POST /api/generated accepts difficulty and topic, and rejects anything else', async () => {
    const ctx = await aiApp();
    ctx.env.ai.nextGenerate(sampleDraft('rue.p1'));
    expect((await ctx.post('/api/generated', { type: 'rue.p1', difficulty: 3, topic: 'trains' })).statusCode).toBe(201);
    for (const body of [{}, { type: 'rue.p6' }, { type: 'rue.p2', difficulty: 4 }, { type: 'rue.p2', difficulty: 0 }, { type: 'rue.p2', topic: 'x'.repeat(61) }, { type: 'rue.p2', extra: 1 }, { type: 'writing.p1' }]) {
      const response = await ctx.post('/api/generated', body);
      expect(response.statusCode, JSON.stringify(body)).toBe(400);
      expect(response.json().error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('POST /api/generated answers 502 with the issues when Claude cannot write a valid task', async () => {
    const ctx = await aiApp();
    const bad = sampleDraft('rue.p2');
    bad.questions[0].answers = ['take', 'Take'];
    ctx.env.ai.nextGenerate(bad).nextGenerate(bad);
    const response = await ctx.post('/api/generated', { type: 'rue.p2' });
    expect(response.statusCode).toBe(502);
    expect(response.json().error).toMatchObject({ code: 'AI_BAD_RESPONSE', details: { issues: [expect.stringContaining('answers')] } });
  });

  it('POST /api/generated answers 409 without a key or consent, and 429 at the limit', async () => {
    const noKey = await aiApp({ key: false });
    expect((await noKey.post('/api/generated', { type: 'rue.p2' })).json().error.code).toBe('AI_KEY_MISSING');
    const noConsent = await aiApp({ consent: false });
    const response = await noConsent.post('/api/generated', { type: 'rue.p2' });
    expect([response.statusCode, response.json().error.code]).toEqual([409, 'AI_CONSENT_REQUIRED']);
    const full = await aiApp();
    for (let i = 0; i < 5; i += 1) full.env.adapters.aiUsage.finishCall(full.env.adapters.aiUsage.insertCall({ feature: 'generate', dayKey: '2026-11-05', model: 'm', requestedAt: 1 }), { status: 'ok', finishedAt: 2 });
    const limit = await full.post('/api/generated', { type: 'rue.p2' });
    expect([limit.statusCode, limit.json().error.code]).toEqual([429, 'AI_DAILY_LIMIT']);
  });

  it('GET /api/generated lists with the usage, and filters by type and status', async () => {
    const ctx = await aiApp();
    ctx.env.ai.nextGenerate(sampleDraft('rue.p2')).nextGenerate(sampleDraft('rue.p1'));
    await ctx.post('/api/generated', { type: 'rue.p2' });
    ctx.env.clock.advance(1000);
    await ctx.post('/api/generated', { type: 'rue.p1' });
    const all = (await ctx.get('/api/generated')).json();
    expect(all.items.map((t) => t.id)).toEqual(['rue-p1-ai-0002', 'rue-p2-ai-0001']);
    expect(all.usage).toEqual({ usedToday: 2, dailyLimit: 5 });
    expect((await ctx.get('/api/generated?type=rue.p2')).json().items.map((t) => t.id)).toEqual(['rue-p2-ai-0001']);
    expect((await ctx.get('/api/generated?status=flagged')).json().items).toEqual([]);
    for (const url of ['/api/generated?type=rue.p6', '/api/generated?status=gone', '/api/generated?x=1']) expect((await ctx.get(url)).statusCode, url).toBe(400);
  });

  it('PATCH flags and unflags, DELETE removes with 204', async () => {
    const ctx = await aiApp();
    ctx.env.ai.nextGenerate(sampleDraft('rue.p2'));
    await ctx.post('/api/generated', { type: 'rue.p2' });
    const flagged = await patch(ctx, '/api/generated/rue-p2-ai-0001', { status: 'flagged', note: 'Ambigua.' });
    expect(flagged.statusCode).toBe(200);
    expect(flagged.json().task).toMatchObject({ status: 'flagged', flagNote: 'Ambigua.' });
    expect((await patch(ctx, '/api/generated/rue-p2-ai-0001', { status: 'active' })).json().task).toMatchObject({ status: 'active', flagNote: null });
    const removed = await del(ctx, '/api/generated/rue-p2-ai-0001');
    expect(removed.statusCode).toBe(204);
    expect(removed.body).toBe('');
    expect((await del(ctx, '/api/generated/rue-p2-ai-0001')).statusCode).toBe(404);
    expect((await patch(ctx, '/api/generated/rue-p2-ai-0001', { status: 'flagged' })).statusCode).toBe(404);
  });

  it('validates the id, the status and the note of PATCH and the id of DELETE', async () => {
    const ctx = await aiApp();
    for (const [url, body] of [
      ['/api/generated/not-an-id', { status: 'flagged' }],
      ['/api/generated/rue-p6-ai-0001', { status: 'flagged' }],
      ['/api/generated/rue-p2-ai-1', { status: 'flagged' }],
      ['/api/generated/rue-p2-ai-0001', { status: 'deleted' }],
      ['/api/generated/rue-p2-ai-0001', {}],
      ['/api/generated/rue-p2-ai-0001', { status: 'flagged', note: 'x'.repeat(501) }],
      ['/api/generated/rue-p2-ai-0001', { status: 'flagged', extra: true }],
    ]) {
      expect((await patch(ctx, url, body)).statusCode, `${url} ${JSON.stringify(body)}`).toBe(400);
    }
    expect((await del(ctx, '/api/generated/not-an-id')).statusCode).toBe(400);
  });

  it('GET /api/tasks/:id answers with the origin of a generated task', async () => {
    const ctx = await aiApp();
    ctx.env.ai.nextGenerate(sampleDraft('rue.p2'));
    await ctx.post('/api/generated', { type: 'rue.p2' });
    const detail = (await ctx.get('/api/tasks/rue-p2-ai-0001')).json();
    expect(detail.origin).toBe('generated');
    expect(detail.generated).toMatchObject({ status: 'active', model: 'claude-opus-5-5', topic: null, flagNote: null });
    expect(detail.task.pool).toBe('generated');
    expect((await ctx.get('/api/tasks/rue-p2-001')).json()).toMatchObject({ origin: 'content', generated: null });
  });

  it('lets a generated task be played through the practice routes', async () => {
    const ctx = await aiApp();
    ctx.env.ai.nextGenerate(sampleDraft('rue.p2'));
    await ctx.post('/api/generated', { type: 'rue.p2' });
    const { session } = (await ctx.post('/api/practice/sessions', { taskId: 'rue-p2-ai-0001', mode: 'practice' })).json();
    const answered = await ctx.post(`/api/practice/sessions/${session.id}/answers`, { answers: [{ questionId: 'rue-p2-ai-0001.1', response: { text: 'take' } }] });
    expect(answered.statusCode).toBe(200);
    expect(answered.json().results[0]).toMatchObject({ correct: true, isFirstAttempt: false });
  });
});

describe('Speaking transcripts and feedback', () => {
  const transcript = (over = {}) => ({ text: 'I think the family enjoys the picnic', lang: 'en-GB', engine: 'web-speech', edited: false, confidence: 0.8, ...over });

  it('PUT .../transcript stores it and returns the recording', async () => {
    const ctx = await aiApp();
    const { recording } = await ctx.env.services.speaking.uploadRecording({ taskId: 'speaking-p1-001', part: 1, durationMs: 10_000, mimeType: 'audio/webm', data: Buffer.from('abc') });
    const response = await put(ctx, `/api/speaking/recordings/${recording.id}/transcript`, transcript());
    expect(response.statusCode).toBe(200);
    expect(response.json().recording).toMatchObject({ id: recording.id, transcript: { text: 'I think the family enjoys the picnic', wordCount: 7, engine: 'web-speech', edited: false, confidence: 0.8 } });
    expect((await ctx.get('/api/speaking/recordings?taskId=speaking-p1-001')).json().items[0].transcript.text).toBe('I think the family enjoys the picnic');
  });

  it('PUT .../transcript takes defaults for edited and confidence', async () => {
    const ctx = await aiApp();
    const { recording } = await ctx.env.services.speaking.uploadRecording({ taskId: 'speaking-p1-001', part: 1, durationMs: 10_000, mimeType: 'audio/webm', data: Buffer.from('abc') });
    const response = await put(ctx, `/api/speaking/recordings/${recording.id}/transcript`, { text: 'typed text', lang: 'en', engine: 'manual' });
    expect(response.json().recording.transcript).toMatchObject({ edited: false, confidence: null, lang: 'en' });
  });

  it('PUT .../transcript answers 409 SPEECH_CONSENT_REQUIRED for recognised text without consent', async () => {
    const ctx = await makeApp();
    const { recording } = await ctx.env.services.speaking.uploadRecording({ taskId: 'speaking-p1-001', part: 1, durationMs: 10_000, mimeType: 'audio/webm', data: Buffer.from('abc') });
    const response = await put(ctx, `/api/speaking/recordings/${recording.id}/transcript`, transcript());
    expect([response.statusCode, response.json().error.code]).toEqual([409, 'SPEECH_CONSENT_REQUIRED']);
    expect((await put(ctx, `/api/speaking/recordings/${recording.id}/transcript`, transcript({ engine: 'manual', confidence: null }))).statusCode).toBe(200);
  });

  it('PUT .../transcript validates its body and answers 404 for unknown recordings', async () => {
    const ctx = await aiApp();
    const { recording } = await ctx.env.services.speaking.uploadRecording({ taskId: 'speaking-p1-001', part: 1, durationMs: 10_000, mimeType: 'audio/webm', data: Buffer.from('abc') });
    const url = `/api/speaking/recordings/${recording.id}/transcript`;
    for (const body of [{}, transcript({ text: '' }), transcript({ text: 'x'.repeat(5001) }), transcript({ lang: 'fr' }), transcript({ engine: 'cloud' }), transcript({ confidence: 1.5 }), transcript({ confidence: -0.1 }), transcript({ edited: 'yes' }), transcript({ extra: 1 })]) {
      expect((await put(ctx, url, body)).statusCode, JSON.stringify(body).slice(0, 60)).toBe(400);
    }
    expect((await put(ctx, '/api/speaking/recordings/999/transcript', transcript())).statusCode).toBe(404);
    expect((await put(ctx, '/api/speaking/recordings/abc/transcript', transcript())).statusCode).toBe(400);
    expect((await put(ctx, url, transcript({ confidence: null, engine: 'manual' }))).statusCode).toBe(200);
  });

  it('POST /api/speaking/feedback answers 201 and GET lists it', async () => {
    const ctx = await aiApp();
    const recording = await recordingWithTranscript(ctx);
    ctx.env.ai.nextSpeaking(SAMPLE_SPEAKING_FEEDBACK);
    const response = await ctx.post('/api/speaking/feedback', { taskId: 'speaking-p2-001', recordingIds: [recording.id] });
    expect(response.statusCode).toBe(201);
    expect(response.json().feedback).toMatchObject({ taskId: 'speaking-p2-001', recordingIds: [recording.id], model: 'claude-opus-5-5', feedback: SAMPLE_SPEAKING_FEEDBACK });
    const list = (await ctx.get('/api/speaking/feedback?taskId=speaking-p2-001')).json();
    expect(list.items.map((f) => f.id)).toEqual([response.json().feedback.id]);
    expect((await ctx.get('/api/speaking/feedback?taskId=speaking-p1-001')).json()).toEqual({ items: [] });
  });

  it('POST /api/speaking/feedback answers the 409s and 404s of R19', async () => {
    const ctx = await aiApp();
    const short = await recordingWithTranscript(ctx, 5);
    const bare = (await ctx.env.services.speaking.uploadRecording({ taskId: 'speaking-p2-001', part: 2, durationMs: 1000, mimeType: 'audio/webm', data: Buffer.from('abc') })).recording;
    const code = async (body) => (await ctx.post('/api/speaking/feedback', body)).json().error.code;
    expect(await code({ taskId: 'speaking-p2-001', recordingIds: [short.id] })).toBe('TRANSCRIPT_TOO_SHORT');
    expect(await code({ taskId: 'speaking-p2-001', recordingIds: [bare.id] })).toBe('TRANSCRIPT_MISSING');
    expect(await code({ taskId: 'speaking-p2-001', recordingIds: [999] })).toBe('NOT_FOUND');
    expect(await code({ taskId: 'speaking-p9-001', recordingIds: [short.id] })).toBe('NOT_FOUND');
    const status = (await ctx.post('/api/speaking/feedback', { taskId: 'speaking-p2-001', recordingIds: [short.id] })).statusCode;
    expect(status).toBe(409);
  });

  it('POST /api/speaking/feedback validates its body', async () => {
    const ctx = await aiApp();
    for (const body of [{}, { taskId: 'speaking-p2-001' }, { taskId: 'speaking-p2-001', recordingIds: [] }, { taskId: 'speaking-p2-001', recordingIds: [1, 1] }, { taskId: 'speaking-p2-001', recordingIds: Array.from({ length: 9 }, (_, i) => i + 1) }, { taskId: 'speaking-p2-001', recordingIds: ['a'] }, { taskId: 'UPPER', recordingIds: [1] }, { taskId: 'speaking-p2-001', recordingIds: [1], extra: 1 }]) {
      const response = await ctx.post('/api/speaking/feedback', body);
      expect(response.statusCode, JSON.stringify(body)).toBe(400);
    }
  });

  it('GET /api/speaking/feedback needs a task id', async () => {
    const ctx = await aiApp();
    expect((await ctx.get('/api/speaking/feedback')).statusCode).toBe(400);
    expect((await ctx.get('/api/speaking/feedback?taskId=speaking-p2-001&x=1')).statusCode).toBe(400);
  });
});

describe('the security hooks cover every new route with effects', () => {
  const calls = [
    ['POST', '/api/practice/attempts/1/explanation', undefined],
    ['POST', '/api/generated', { type: 'rue.p2' }],
    ['PATCH', '/api/generated/rue-p2-ai-0001', { status: 'flagged' }],
    ['DELETE', '/api/generated/rue-p2-ai-0001', undefined],
    ['PUT', '/api/speaking/recordings/1/transcript', { text: 'hello', lang: 'en-GB', engine: 'manual', edited: false, confidence: null }],
    ['POST', '/api/speaking/feedback', { taskId: 'speaking-p2-001', recordingIds: [1] }],
  ];

  it.each(calls)('%s %s answers 403 without the app header and from another origin', async (method, url, payload) => {
    const ctx = await aiApp();
    const noHeader = await ctx.call(method, url, { payload, headers: { 'x-learnish-client': undefined } });
    expect(noHeader.statusCode).toBe(403);
    expect(noHeader.json().error.code).toBe('CROSS_SITE_BLOCKED');
    const foreign = await ctx.call(method, url, { payload, headers: { origin: 'http://evil.example' } });
    expect(foreign.statusCode).toBe(403);
    const crossSite = await ctx.call(method, url, { payload, headers: { 'sec-fetch-site': 'cross-site' } });
    expect(crossSite.statusCode).toBe(403);
  });
});
