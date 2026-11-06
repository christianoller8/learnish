import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiClient } from './client.js';

/** Fake fetch that records calls and always replies with `reply`. */
function setup(reply = () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })) {
  const calls = [];
  const fetchImpl = vi.fn(async (url, init = {}) => {
    calls.push({ url, init });
    return reply();
  });
  const api = createApiClient({ fetchImpl });
  return { api, last: () => calls.at(-1) };
}

describe('v2.1 endpoints', () => {
  /** [label, call, method, url, body] */
  const cases = [
    ['getComponentSeries', (a) => a.getComponentSeries({ days: 90 }), 'GET', '/api/progress/components?days=90'],
    ['getComponentSeries (no query)', (a) => a.getComponentSeries(), 'GET', '/api/progress/components'],
    ['getAnswerStrip', (a) => a.getAnswerStrip({ component: 'reading', days: 30, limit: 40 }), 'GET', '/api/progress/answers?component=reading&days=30&limit=40'],
    ['getReadiness', (a) => a.getReadiness(), 'GET', '/api/progress/readiness'],
    ['getWeeklySummary', (a) => a.getWeeklySummary({ week: '2026-11-02' }), 'GET', '/api/progress/weekly?week=2026-11-02'],
    ['getWeekChallenges', (a) => a.getWeekChallenges(), 'GET', '/api/challenges/week'],
    ['getChallengeHistory', (a) => a.getChallengeHistory({ weeks: 8 }), 'GET', '/api/challenges/history?weeks=8'],
    ['explainAttempt', (a) => a.explainAttempt(41), 'POST', '/api/practice/attempts/41/explanation'],
    ['generateTask', (a) => a.generateTask({ type: 'rue.p2', difficulty: 2, topic: 'travel' }), 'POST', '/api/generated', { type: 'rue.p2', difficulty: 2, topic: 'travel' }],
    ['listGeneratedTasks', (a) => a.listGeneratedTasks({ type: 'rue.p1', status: 'flagged' }), 'GET', '/api/generated?type=rue.p1&status=flagged'],
    ['updateGeneratedTask', (a) => a.updateGeneratedTask('rue-p1-ai-0001', { status: 'flagged', note: 'odd' }), 'PATCH', '/api/generated/rue-p1-ai-0001', { status: 'flagged', note: 'odd' }],
    ['deleteGeneratedTask', (a) => a.deleteGeneratedTask('rue-p1-ai-0001'), 'DELETE', '/api/generated/rue-p1-ai-0001'],
    [
      'saveRecordingTranscript',
      (a) => a.saveRecordingTranscript(9, { text: 'hello', lang: 'en-GB', engine: 'manual', edited: true, confidence: null }),
      'PUT',
      '/api/speaking/recordings/9/transcript',
      { text: 'hello', lang: 'en-GB', engine: 'manual', edited: true, confidence: null },
    ],
    ['requestSpeakingFeedback', (a) => a.requestSpeakingFeedback({ taskId: 'sp-1', recordingIds: [1, 2] }), 'POST', '/api/speaking/feedback', { taskId: 'sp-1', recordingIds: [1, 2] }],
    ['listSpeakingFeedback', (a) => a.listSpeakingFeedback({ taskId: 'sp-1' }), 'GET', '/api/speaking/feedback?taskId=sp-1'],
  ];

  it.each(cases)('%s', async (_label, call, method, url, body) => {
    const { api, last } = setup();
    await call(api);
    expect(last().url).toBe(url);
    expect(last().init.method).toBe(method);
    expect(last().init.headers['X-Learnish-Client']).toBe('1');
    if (body === undefined) expect(last().init.body).toBeUndefined();
    else expect(JSON.parse(last().init.body)).toEqual(body);
  });

  it('forwards the caller signal on reads', async () => {
    const { api, last } = setup();
    const controller = new AbortController();
    await api.getReadiness({ signal: controller.signal });
    expect(last().init.signal).toBeInstanceOf(AbortSignal);
  });

  it('returns null for a 204 delete', async () => {
    const { api } = setup(() => new Response(null, { status: 204 }));
    await expect(api.deleteGeneratedTask('rue-p1-ai-0001')).resolves.toBeNull();
  });

  describe('long timeouts', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());
    const hanging = () =>
      vi.fn((url, init) => new Promise((resolve, reject) => init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))));

    it.each([
      ['explainAttempt', (a) => a.explainAttempt(1), 45_000],
      ['generateTask', (a) => a.generateTask({ type: 'rue.p1' }), 270_000],
      ['requestSpeakingFeedback', (a) => a.requestSpeakingFeedback({ taskId: 't', recordingIds: [1] }), 150_000],
    ])('%s waits its own limit before timing out', async (_label, call, ms) => {
      const api = createApiClient({ fetchImpl: hanging() });
      let settled = false;
      const promise = call(api)
        .catch((e) => e)
        .finally(() => {
          settled = true;
        });
      await vi.advanceTimersByTimeAsync(ms - 1_000);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1_500);
      expect(await promise).toMatchObject({ code: 'TIMEOUT' });
    });
  });
});
