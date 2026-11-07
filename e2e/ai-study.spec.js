import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, request as playwrightRequest, test } from '@playwright/test';

// The AI features of the server (MEJORAS R10, R18, R19) end to end at the REST level, with the simulated Claude
// (`LEARNISH_AI_FAKE=1`, which never reaches Anthropic). The spec starts its own server on a free port with its own
// data folder, so the keys, consents, counters and daily caps it uses cannot disturb the specs that drive the browser.

const API_KEY = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz';
const P2_ANSWERS = ['take', 'no', 'for', 'on', 'of', 'for', 'since', 'that'];
const words = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');

/** @type {import('node:child_process').ChildProcess} */
let server;
/** @type {import('@playwright/test').APIRequestContext} */
let api;
let dataDir;
let baseURL;

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function waitForHealth(baseURL) {
  const deadline = Date.now() + 45_000;
  for (;;) {
    try {
      const response = await fetch(`${baseURL}/api/health`);
      if (response.ok) return;
    } catch {
      // The server is still starting.
    }
    if (Date.now() > deadline) throw new Error('The AI spec server did not start');
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

test.describe('@v21 AI study API', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    const port = await freePort();
    baseURL = `http://127.0.0.1:${port}`;
    dataDir = mkdtempSync(join(tmpdir(), 'learnish-ai-spec-'));
    server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/src/main.js'], {
      env: {
        ...process.env,
        LEARNISH_PORT: String(port),
        LEARNISH_DATA_DIR: dataDir,
        LEARNISH_CONTENT_DIR: 'server/test/fixtures/content',
        LEARNISH_NO_BROWSER: '1',
        LEARNISH_AI_FAKE: '1',
        LEARNISH_SECRET_CIPHER: 'aes-gcm',
      },
      stdio: 'ignore',
    });
    await waitForHealth(baseURL);
    api = await playwrightRequest.newContext({ baseURL, extraHTTPHeaders: { 'X-Learnish-Client': '1' } });
  });

  test.afterAll(async () => {
    await api?.dispose();
    if (server && server.exitCode === null) {
      await new Promise((resolve) => {
        server.once('exit', resolve);
        server.kill();
      });
    }
    try {
      rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      // A locked folder in the temp directory is harmless.
    }
  });

  const json = async (response, status) => {
    expect(response.status(), await response.text()).toBe(status);
    return status === 204 ? null : response.json();
  };

  /** Plays question 1..n of a task in practice mode and returns the session id and the results. */
  async function play(taskId, texts) {
    const { session } = await json(await api.post('/api/practice/sessions', { data: { taskId, mode: 'practice' } }), 201);
    const answers = texts.map((text, i) => ({ questionId: `${taskId}.${i + 1}`, response: { text } }));
    const { results } = await json(await api.post(`/api/practice/sessions/${session.id}/answers`, { data: { answers } }), 200);
    return { sessionId: session.id, results };
  }

  test('the server says its Claude is simulated', async () => {
    expect((await json(await api.get('/api/health'), 200)).aiFake).toBe(true);
  });

  test('without a key or consent, the AI features explain what is missing', async () => {
    const { results } = await play('rue-p2-001', ['zzz']);
    const missing = await json(await api.post(`/api/practice/attempts/${results[0].attemptId}/explanation`), 409);
    expect(missing.error.code).toBe('AI_KEY_MISSING');
    expect((await json(await api.post('/api/generated', { data: { type: 'rue.p2' } }), 409)).error.code).toBe('AI_KEY_MISSING');

    await json(await api.put('/api/settings/ai/key', { data: { apiKey: API_KEY } }), 200);
    const noConsent = await json(await api.post(`/api/practice/attempts/${results[0].attemptId}/explanation`), 409);
    expect(noConsent.error.code).toBe('AI_CONSENT_REQUIRED');

    await json(await api.patch('/api/profile', { data: { aiConsent: true, speechConsent: true } }), 200);
  });

  test('explains a mistake once and serves the second request from the cache', async () => {
    const { results } = await play('rue-p2-001', ['zzz']);
    const first = await json(await api.post(`/api/practice/attempts/${results[0].attemptId}/explanation`), 200);
    expect(first.explanation).toMatchObject({ attemptId: results[0].attemptId, cached: false, model: 'claude-haiku-5-5' });
    for (const field of ['whyWrongEs', 'whyRightEs', 'tipEs']) expect(first.explanation[field].length).toBeGreaterThan(10);

    const second = await json(await api.post(`/api/practice/attempts/${results[0].attemptId}/explanation`), 200);
    expect(second.explanation).toMatchObject({ cached: true, whyWrongEs: first.explanation.whyWrongEs });

    const settings = await json(await api.get('/api/settings/ai'), 200);
    expect(settings.features.find((feature) => feature.id === 'explain').usedToday).toBe(1);
  });

  test('refuses to explain an answer that is already right', async () => {
    const { results } = await play('rue-p2-001', ['to']);
    const response = await json(await api.post(`/api/practice/attempts/${results[0].attemptId}/explanation`), 409);
    expect(response.error.code).toBe('NOT_WRONG');
  });

  test('generates a Part 2 exercise, plays it without a sticker or a change in Progress, flags it and deletes it', async () => {
    const strip = ({ totals, ...rest }) => ({ rest, firstAttempts: totals.firstAttempts });
    const before = strip(await json(await api.get('/api/progress/summary'), 200));

    const { task } = await json(await api.post('/api/generated', { data: { type: 'rue.p2' } }), 201);
    expect(task).toMatchObject({ id: 'rue-p2-ai-0001', type: 'rue.p2', status: 'active', questionCount: 8, model: 'claude-opus-5-5' });

    const detail = await json(await api.get(`/api/tasks/${task.id}`), 200);
    expect(detail).toMatchObject({ origin: 'generated', generated: { status: 'active' }, task: { id: task.id, pool: 'generated' } });
    expect(JSON.stringify(detail)).not.toContain('explanationEs');

    const { sessionId, results } = await play(task.id, P2_ANSWERS);
    expect(results.every((result) => result.correct && result.isFirstAttempt === false)).toBe(true);
    const finished = await json(await api.post(`/api/practice/sessions/${sessionId}/finish`), 200);
    expect(finished.rewards.sticker).toBeNull();

    expect(strip(await json(await api.get('/api/progress/summary'), 200))).toEqual(before);
    expect((await json(await api.get('/api/generated'), 200)).items[0].progress).toMatchObject({ sessions: 1, completedSessions: 1, bestScore: 8 });

    const flagged = await json(await api.patch(`/api/generated/${task.id}`, { data: { status: 'flagged', note: 'Revisar la clave 2.' } }), 200);
    expect(flagged.task).toMatchObject({ status: 'flagged', flagNote: 'Revisar la clave 2.' });
    expect((await json(await api.patch(`/api/generated/${task.id}`, { data: { status: 'active' } }), 200)).task).toMatchObject({ status: 'active', flagNote: null });

    await json(await api.delete(`/api/generated/${task.id}`), 204);
    await json(await api.get(`/api/tasks/${task.id}`), 404);

    const next = await json(await api.post('/api/generated', { data: { type: 'rue.p2' } }), 201);
    expect(next.task.id).toBe('rue-p2-ai-0002');
  });

  test('explains a mistake made in a generated exercise', async () => {
    const { items } = await json(await api.get('/api/generated'), 200);
    const task = items[0];
    const { results } = await play(task.id, ['zzz']);
    const response = await json(await api.post(`/api/practice/attempts/${results[0].attemptId}/explanation`), 200);
    expect(response.explanation.questionId).toBe(`${task.id}.1`);
  });

  test('stores a transcript and reviews it, with no pronunciation score', async () => {
    const upload = await api.post('/api/speaking/recordings?taskId=speaking-p1-001&part=1&durationMs=20000', {
      headers: { 'Content-Type': 'audio/webm' },
      data: Buffer.from('fake audio'),
    });
    const { recording } = await json(upload, 201);
    expect(recording.transcript).toBeNull();

    const saved = await json(
      await api.put(`/api/speaking/recordings/${recording.id}/transcript`, { data: { text: words(25), lang: 'en-GB', engine: 'manual', edited: true, confidence: null } }),
      200,
    );
    expect(saved.recording.transcript).toMatchObject({ wordCount: 25, engine: 'manual', edited: true });

    const { feedback } = await json(await api.post('/api/speaking/feedback', { data: { taskId: 'speaking-p1-001', recordingIds: [recording.id] } }), 201);
    expect(Object.keys(feedback.feedback.scores).sort()).toEqual(['discourseManagement', 'globalAchievement', 'grammarVocabulary', 'interactiveCommunication']);
    expect(feedback.feedback.transcriptCaveatEs).toMatch(/pronunciación/);

    const list = await json(await api.get('/api/speaking/feedback?taskId=speaking-p1-001'), 200);
    expect(list.items.map((item) => item.id)).toEqual([feedback.id]);

    const assessments = await json(await api.get('/api/speaking/assessments?taskId=speaking-p1-001'), 200);
    expect(assessments.items).toEqual([]);
  });

  test('asks for more words before reviewing a short transcript', async () => {
    const upload = await api.post('/api/speaking/recordings?taskId=speaking-p1-001&part=1&durationMs=3000', { headers: { 'Content-Type': 'audio/webm' }, data: Buffer.from('fake audio') });
    const { recording } = await json(upload, 201);
    await json(await api.put(`/api/speaking/recordings/${recording.id}/transcript`, { data: { text: 'just a few words', lang: 'en-GB', engine: 'manual' } }), 200);
    const response = await json(await api.post('/api/speaking/feedback', { data: { taskId: 'speaking-p1-001', recordingIds: [recording.id] } }), 409);
    expect(response.error.code).toBe('TRANSCRIPT_TOO_SHORT');
  });

  test('the routes with effects refuse requests without the app header', async () => {
    const bare = await playwrightRequest.newContext({ baseURL });
    expect((await bare.post('/api/generated', { data: { type: 'rue.p2' } })).status()).toBe(403);
    expect((await bare.delete('/api/generated/rue-p2-ai-0002')).status()).toBe(403);
    expect((await bare.post('/api/speaking/feedback', { data: { taskId: 'speaking-p1-001', recordingIds: [1] } })).status()).toBe(403);
    await bare.dispose();
  });
});
