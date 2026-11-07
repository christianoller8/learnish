// Transcripts of Speaking recordings and the AI feedback built on them (MEJORAS R19).
import { describe, expect, it } from 'vitest';
import { AiError } from '../../src/domain/errors.js';
import { SAMPLE_SPEAKING_FEEDBACK } from '../../src/adapters/anthropic/fake.js';
import { aiEnv, codeOf, errorOf } from './ai-helpers.js';

const DAY = '2026-11-05';
const TASK = 'speaking-p2-001';
const words = (n, prefix = 'word') => Array.from({ length: n }, (_, i) => `${prefix}${i}`).join(' ');
const TRANSCRIPT = (over = {}) => ({ text: 'I think the family enjoys the picnic because the weather is warm', lang: 'en-GB', engine: 'web-speech', edited: false, confidence: 0.9, ...over });

function speechEnv(options) {
  const env = aiEnv(options);
  env.adapters.profile.update({ speechConsentAt: env.clock.now() }, env.clock.now());
  return env;
}

async function upload(env, extra = {}) {
  const { recording } = await env.services.speaking.uploadRecording({ taskId: TASK, part: 2, promptIndex: 0, durationMs: 30_000, mimeType: 'audio/webm', data: Buffer.from('abc'), ...extra });
  return recording;
}

/** A recording with a saved transcript of `count` words. */
async function take(env, count, extra = {}) {
  const recording = await upload(env, extra);
  env.services.aiStudy.saveTranscript(recording.id, TRANSCRIPT({ text: words(count) }));
  return recording;
}

const feedback = (env, recordingIds, taskId = TASK) => env.services.aiStudy.requestSpeakingFeedback({ taskId, recordingIds });

describe('recordings carry their transcript', () => {
  it('starts with none and lists it once saved', async () => {
    const env = speechEnv();
    const recording = await upload(env);
    expect(recording.transcript).toBeNull();
    env.services.aiStudy.saveTranscript(recording.id, TRANSCRIPT());
    expect(env.services.speaking.listRecordings({ taskId: TASK }).items[0].transcript).toEqual({
      text: 'I think the family enjoys the picnic because the weather is warm',
      lang: 'en-GB',
      engine: 'web-speech',
      edited: false,
      confidence: 0.9,
      wordCount: 12,
      savedAt: env.clock.now(),
    });
  });
});

describe('saveTranscript', () => {
  it('stores the text with its metadata and returns the recording', async () => {
    const env = speechEnv();
    const recording = await upload(env);
    const { recording: saved } = env.services.aiStudy.saveTranscript(recording.id, TRANSCRIPT({ edited: true, confidence: 0.5, lang: 'en-US' }));
    expect(saved).toMatchObject({ id: recording.id, taskId: TASK, url: `/api/speaking/recordings/${recording.id}/audio`, transcript: { edited: true, confidence: 0.5, lang: 'en-US', wordCount: 12 } });
  });

  it('counts words separated by spaces and trims the text', async () => {
    const env = speechEnv();
    const recording = await upload(env);
    const { recording: saved } = env.services.aiStudy.saveTranscript(recording.id, TRANSCRIPT({ text: '  one   two\nthree  ' }));
    expect(saved.transcript).toMatchObject({ text: 'one   two\nthree', wordCount: 3 });
  });

  it('replaces an earlier transcript', async () => {
    const env = speechEnv();
    const recording = await upload(env);
    env.services.aiStudy.saveTranscript(recording.id, TRANSCRIPT({ text: 'first take of the answer' }));
    const { recording: saved } = env.services.aiStudy.saveTranscript(recording.id, TRANSCRIPT({ text: 'second', engine: 'manual', edited: true, confidence: null }));
    expect(saved.transcript).toMatchObject({ text: 'second', engine: 'manual', confidence: null, wordCount: 1 });
  });

  it('refuses a recognised transcript without the speech consent, but accepts a typed one', async () => {
    const env = aiEnv();
    const recording = await upload(env);
    const error = await errorOf(() => env.services.aiStudy.saveTranscript(recording.id, TRANSCRIPT()));
    expect(error).toMatchObject({ code: 'SPEECH_CONSENT_REQUIRED', message: expect.stringContaining('transcripción') });
    const { recording: saved } = env.services.aiStudy.saveTranscript(recording.id, TRANSCRIPT({ engine: 'manual', confidence: null }));
    expect(saved.transcript.engine).toBe('manual');
  });

  it('accepts a recognised transcript again once the consent is withdrawn and given back', async () => {
    const env = speechEnv();
    const recording = await upload(env);
    env.adapters.profile.update({ speechConsentAt: null }, env.clock.now());
    expect(await codeOf(() => env.services.aiStudy.saveTranscript(recording.id, TRANSCRIPT()))).toBe('SPEECH_CONSENT_REQUIRED');
    env.adapters.profile.update({ speechConsentAt: env.clock.now() }, env.clock.now());
    expect(await codeOf(() => env.services.aiStudy.saveTranscript(recording.id, TRANSCRIPT()))).toBeNull();
  });

  it('404 for an unknown recording and 400 for a blank text', async () => {
    const env = speechEnv();
    expect(await codeOf(() => env.services.aiStudy.saveTranscript(999, TRANSCRIPT()))).toBe('NOT_FOUND');
    const recording = await upload(env);
    expect(await codeOf(() => env.services.aiStudy.saveTranscript(recording.id, TRANSCRIPT({ text: '   ' })))).toBe('VALIDATION_ERROR');
  });

  it('works without the AI key: the transcript is stored on the PC only', async () => {
    const env = speechEnv({ key: false, consent: false });
    const recording = await upload(env);
    expect(await codeOf(() => env.services.aiStudy.saveTranscript(recording.id, TRANSCRIPT()))).toBeNull();
    expect(env.ai.speakingCalls).toHaveLength(0);
  });
});

describe('requestSpeakingFeedback: what Claude receives', () => {
  it('sends the task, and every take with its transcript, speed and engine, in prompt order', async () => {
    const env = speechEnv();
    const second = await take(env, 12, { promptIndex: 1, durationMs: 15_000 });
    const first = await take(env, 12, { promptIndex: 0, durationMs: 30_000 });
    env.ai.nextSpeaking(SAMPLE_SPEAKING_FEEDBACK);
    await feedback(env, [second.id, first.id]);

    const { input, apiKey } = env.ai.speakingCalls[0];
    expect(apiKey).toMatch(/^sk-ant-/);
    expect(input.taskType).toBe('speaking.p2');
    expect(input.part).toBe(2);
    expect(input.task).toMatchObject({
      title: 'Time spent outdoors',
      examinerPrompt: 'Here are your photographs. They show people spending time outdoors.',
      question: 'Why might the people have chosen to spend time in these places?',
      followUp: 'Which of these activities would you prefer to do?',
    });
    expect(input.task.scenes).toEqual([
      { caption: 'A family having a picnic in the park', description: expect.stringContaining('family of four') },
      { caption: 'Two friends cycling in the countryside', description: expect.stringContaining('friends') },
    ]);
    expect(input.takes).toEqual([
      { recordingId: first.id, promptIndex: 0, promptText: 'Why might the people have chosen to spend time in these places?', transcript: words(12), wordCount: 12, durationMs: 30_000, wordsPerMinute: 24, engine: 'web-speech', edited: false },
      { recordingId: second.id, promptIndex: 1, promptText: 'Which of these activities would you prefer to do?', transcript: words(12), wordCount: 12, durationMs: 15_000, wordsPerMinute: 48, engine: 'web-speech', edited: false },
    ]);
  });

  it('describes each part with its own fields', async () => {
    const env = speechEnv();
    for (const [taskId, part, pieces] of [
      ['speaking-p1-001', 1, { questions: expect.arrayContaining(['What do you like doing in your free time?']) }],
      ['speaking-p3-001', 3, { centralQuestion: 'How can a town encourage people to be more active?', prompts: expect.arrayContaining(['Cycle lanes']), decisionQuestion: 'Which two ideas would be the most effective?', partnerLines: expect.any(Array) }],
      ['speaking-p4-001', 4, { questions: expect.arrayContaining(['Is it better to exercise alone or with other people?']) }],
    ]) {
      const recording = await take(env, 25, { taskId, part });
      env.ai.nextSpeaking(SAMPLE_SPEAKING_FEEDBACK);
      env.clock.advance(1000);
      await feedback(env, [recording.id], taskId);
      expect(env.ai.speakingCalls.at(-1).input.task).toMatchObject(pieces);
    }
  });

  it('says when a transcript was typed or corrected, and reads a zero duration as no speed', async () => {
    const env = speechEnv();
    const recording = await upload(env, { durationMs: 0 });
    env.services.aiStudy.saveTranscript(recording.id, TRANSCRIPT({ text: words(25), engine: 'manual', edited: true, confidence: null }));
    env.ai.nextSpeaking(SAMPLE_SPEAKING_FEEDBACK);
    await feedback(env, [recording.id]);
    expect(env.ai.speakingCalls[0].input.takes[0]).toMatchObject({ engine: 'manual', edited: true, wordsPerMinute: 0 });
  });
});

describe('requestSpeakingFeedback: result', () => {
  it('stores and returns the feedback with the transcripts as they were sent', async () => {
    const env = speechEnv();
    const a = await take(env, 12, { promptIndex: 0 });
    const b = await take(env, 12, { promptIndex: 1 });
    env.ai.nextSpeaking(SAMPLE_SPEAKING_FEEDBACK);
    const { feedback: record } = await feedback(env, [a.id, b.id]);
    expect(record).toEqual({
      id: expect.any(Number),
      taskId: TASK,
      recordingIds: [a.id, b.id],
      transcripts: [
        { recordingId: a.id, promptIndex: 0, text: words(12), wordCount: 12 },
        { recordingId: b.id, promptIndex: 1, text: words(12), wordCount: 12 },
      ],
      feedback: SAMPLE_SPEAKING_FEEDBACK,
      model: 'claude-opus-5-5',
      createdAt: env.clock.now(),
    });
    expect(record).not.toHaveProperty('dayKey');
  });

  it('keeps at most 8 corrections and 6 useful phrases', async () => {
    const env = speechEnv();
    const a = await take(env, 25);
    const correction = (i) => ({ original: `o${i}`, corrected: `c${i}`, explanationEs: 'x', category: 'grammar' });
    const phrase = (i) => ({ phrase: `p${i}`, whenEs: 'x' });
    env.ai.nextSpeaking({ ...SAMPLE_SPEAKING_FEEDBACK, corrections: Array.from({ length: 11 }, (_, i) => correction(i)), usefulLanguage: Array.from({ length: 9 }, (_, i) => phrase(i)) });
    const { feedback: record } = await feedback(env, [a.id]);
    expect(record.feedback.corrections.map((c) => c.original)).toEqual(Array.from({ length: 8 }, (_, i) => `o${i}`));
    expect(record.feedback.usefulLanguage).toHaveLength(6);
  });

  it('does not change the self-assessment, the statistics or the XP', async () => {
    const env = speechEnv();
    const a = await take(env, 25);
    const before = JSON.stringify([env.services.progress.summary(), env.services.gamification.overview(), env.adapters.speaking.listAssessments({ taskId: TASK })]);
    env.ai.nextSpeaking(SAMPLE_SPEAKING_FEEDBACK);
    await feedback(env, [a.id]);
    expect(JSON.stringify([env.services.progress.summary(), env.services.gamification.overview(), env.adapters.speaking.listAssessments({ taskId: TASK })])).toBe(before);
  });

  it('logs the call with its tokens under the speaking feature', async () => {
    const env = speechEnv();
    const a = await take(env, 25);
    env.ai.nextSpeaking(SAMPLE_SPEAKING_FEEDBACK);
    await feedback(env, [a.id]);
    expect(env.adapters.aiUsage.usageForDay(DAY)).toEqual([
      { feature: 'speaking', calls: 1, billedCalls: 1, inputTokens: 2000, outputTokens: 3000, cacheReadTokens: 0, cacheWriteTokens: 0 },
    ]);
  });
});

describe('requestSpeakingFeedback: checks', () => {
  it('404 for an unknown task, a task that is not Speaking, and recordings that do not belong', async () => {
    const env = speechEnv();
    const a = await take(env, 25);
    expect(await codeOf(() => feedback(env, [a.id], 'speaking-p9-001'))).toBe('NOT_FOUND');
    expect(await codeOf(() => feedback(env, [a.id], 'rue-p2-001'))).toBe('NOT_FOUND');
    expect(await codeOf(() => feedback(env, [999]))).toBe('NOT_FOUND');
    expect(await codeOf(() => feedback(env, [a.id], 'speaking-p1-001'))).toBe('NOT_FOUND');
    expect(env.ai.speakingCalls).toHaveLength(0);
  });

  it('409 TRANSCRIPT_MISSING when any take has no transcript', async () => {
    const env = speechEnv();
    const a = await take(env, 25);
    const b = await upload(env, { promptIndex: 1 });
    expect(await errorOf(() => feedback(env, [a.id, b.id]))).toMatchObject({ code: 'TRANSCRIPT_MISSING' });
  });

  it('409 TRANSCRIPT_TOO_SHORT under 20 words in total, and fine at exactly 20', async () => {
    const env = speechEnv();
    const a = await take(env, 10, { promptIndex: 0 });
    const b = await take(env, 9, { promptIndex: 1 });
    expect(await errorOf(() => feedback(env, [a.id, b.id]))).toMatchObject({ code: 'TRANSCRIPT_TOO_SHORT' });
    const c = await take(env, 10, { promptIndex: 2 });
    env.ai.nextSpeaking(SAMPLE_SPEAKING_FEEDBACK);
    expect(await codeOf(() => feedback(env, [a.id, c.id]))).toBeNull();
  });

  it('checks the transcripts before the key, so the user learns what to fix first', async () => {
    const env = speechEnv({ key: false, consent: false });
    const a = await take(env, 5);
    expect(await codeOf(() => feedback(env, [a.id]))).toBe('TRANSCRIPT_TOO_SHORT');
  });

  it('409 AI_KEY_MISSING without a key, then AI_CONSENT_REQUIRED without consent', async () => {
    const env = speechEnv({ key: false, consent: false });
    const a = await take(env, 25);
    expect(await errorOf(() => feedback(env, [a.id]))).toMatchObject({ code: 'AI_KEY_MISSING', message: expect.stringContaining('Ajustes') });
    env.adapters.secrets.setApiKey('sk-ant-test-key-1234567890', 1);
    expect(await errorOf(() => feedback(env, [a.id]))).toMatchObject({ code: 'AI_CONSENT_REQUIRED', message: expect.stringContaining('Anthropic') });
    expect(env.ai.speakingCalls).toHaveLength(0);
  });

  it('asks for 1 to 8 takes', async () => {
    const env = speechEnv();
    const ids = [];
    for (let i = 0; i < 9; i += 1) ids.push((await take(env, 3, { promptIndex: i })).id);
    expect(await codeOf(() => feedback(env, []))).toBe('VALIDATION_ERROR');
    expect(await codeOf(() => feedback(env, ids))).toBe('VALIDATION_ERROR');
    env.ai.nextSpeaking(SAMPLE_SPEAKING_FEEDBACK);
    expect(await codeOf(() => feedback(env, ids.slice(0, 8)))).toBeNull();
  });

  it('sends a take once even when it is listed twice', async () => {
    const env = speechEnv();
    const a = await take(env, 25);
    env.ai.nextSpeaking(SAMPLE_SPEAKING_FEEDBACK);
    await feedback(env, [a.id, a.id]);
    expect(env.ai.speakingCalls[0].input.takes).toHaveLength(1);
  });

  it('409 AI_IN_PROGRESS while another request is running', async () => {
    const env = speechEnv();
    const a = await take(env, 25);
    env.ai.nextSpeaking(SAMPLE_SPEAKING_FEEDBACK).nextSpeaking(SAMPLE_SPEAKING_FEEDBACK);
    const settled = await Promise.allSettled([feedback(env, [a.id]), feedback(env, [a.id])]);
    expect(settled.map((s) => s.status)).toEqual(['fulfilled', 'rejected']);
    expect(settled[1].reason).toMatchObject({ code: 'AI_IN_PROGRESS' });
    env.adapters.aiUsage.insertCall({ feature: 'speaking', dayKey: DAY, model: 'claude-opus-5-5', requestedAt: env.clock.now() - 30_000 });
    expect(await codeOf(() => feedback(env, [a.id]))).toBe('AI_IN_PROGRESS');
  });

  it('429 AI_DAILY_LIMIT after 10 today, with its message', async () => {
    const env = speechEnv();
    const a = await take(env, 25);
    for (let i = 0; i < 10; i += 1) {
      env.ai.nextSpeaking(SAMPLE_SPEAKING_FEEDBACK);
      await feedback(env, [a.id]);
    }
    expect(await errorOf(() => feedback(env, [a.id]))).toMatchObject({ code: 'AI_DAILY_LIMIT', message: 'Has llegado al límite de 10 feedbacks de Speaking al día.' });
    expect(env.ai.speakingCalls).toHaveLength(10);
  });
});

describe('requestSpeakingFeedback: errors from Claude', () => {
  it('counts a refusal against the cap and an outage not, and stores nothing', async () => {
    const env = speechEnv();
    const a = await take(env, 25);
    env.ai.nextSpeaking(new AiError('AI_OFFLINE')).nextSpeaking(new AiError('AI_REFUSED'));
    expect(await codeOf(() => feedback(env, [a.id]))).toBe('AI_OFFLINE');
    expect(env.adapters.aiUsage.countBilledForDay('speaking', DAY)).toBe(0);
    expect(await errorOf(() => feedback(env, [a.id]))).toMatchObject({ code: 'AI_REFUSED', message: expect.stringMatching(/evaluar/) });
    expect(env.adapters.aiUsage.countBilledForDay('speaking', DAY)).toBe(1);
    expect(env.adapters.speaking.listAiFeedback({ taskId: TASK })).toEqual([]);
  });

  it('keeps retry-after of a rate limit and frees the guard after a failure', async () => {
    const env = speechEnv();
    const a = await take(env, 25);
    env.ai.nextSpeaking(new AiError('AI_RATE_LIMITED', { retryAfterSeconds: 20 })).nextSpeaking(SAMPLE_SPEAKING_FEEDBACK);
    expect((await errorOf(() => feedback(env, [a.id]))).details).toEqual({ retryAfterSeconds: 20 });
    env.clock.advance(1000);
    expect((await feedback(env, [a.id])).feedback.taskId).toBe(TASK);
  });
});

describe('listSpeakingFeedback', () => {
  it('lists the feedback of the task, newest first, and nothing for other tasks', async () => {
    const env = speechEnv();
    const a = await take(env, 25);
    const p1 = await take(env, 25, { taskId: 'speaking-p1-001', part: 1 });
    env.ai.nextSpeaking(SAMPLE_SPEAKING_FEEDBACK).nextSpeaking(SAMPLE_SPEAKING_FEEDBACK).nextSpeaking(SAMPLE_SPEAKING_FEEDBACK);
    const one = await feedback(env, [a.id]);
    env.clock.advance(1000);
    const two = await feedback(env, [a.id]);
    await feedback(env, [p1.id], 'speaking-p1-001');
    expect(env.services.aiStudy.listSpeakingFeedback({ taskId: TASK }).items.map((f) => f.id)).toEqual([two.feedback.id, one.feedback.id]);
    expect(env.services.aiStudy.listSpeakingFeedback({ taskId: 'speaking-p3-001' }).items).toEqual([]);
  });
});
