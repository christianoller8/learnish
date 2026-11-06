import { describe, expect, it } from 'vitest';
import { AiError } from '../../src/domain/errors.js';
import { makeEnv } from './helpers.js';

const codeOf = async (fn) => {
  try {
    await fn();
  } catch (error) {
    return error.code;
  }
  return null;
};
const WORDS = Array.from({ length: 150 }, (_, i) => `word${i}`).join(' ');
const SCORES = { content: 4, communicativeAchievement: 4, organisation: 3, language: 3 };

function submitted(env, taskId = 'writing-p1-001', text = WORDS) {
  const { submission } = env.services.writing.createSubmission({ taskId });
  const saved = env.services.writing.saveDraft(submission.id, { text, version: submission.version }).submission;
  return env.services.writing.submit(saved.id, { version: saved.version });
}

describe('WritingService drafts', () => {
  it('lists the practice tasks with their status', () => {
    const env = makeEnv();
    expect(env.services.writing.tasks().items).toEqual([
      { id: 'writing-p1-001', part: 1, genre: 'essay', title: 'Should cities have fewer cars?', status: 'new', lastSubmissionId: null, bestSelfTotal: null },
      { id: 'writing-p2-001', part: 2, genre: 'article', title: 'A article about the old market', status: 'new', lastSubmissionId: null, bestSelfTotal: null },
    ]);
  });

  it('creates a draft once per task and returns the existing one afterwards', () => {
    const env = makeEnv();
    const first = env.services.writing.createSubmission({ taskId: 'writing-p1-001' });
    expect(first.created).toBe(true);
    expect(first.submission).toMatchObject({ status: 'draft', genre: 'essay', text: '', version: 1, wordCount: 0, ai: { status: 'none', feedback: null } });
    const again = env.services.writing.createSubmission({ taskId: 'writing-p1-001' });
    expect(again.created).toBe(false);
    expect(again.submission.id).toBe(first.submission.id);
    expect(env.services.writing.tasks().items[0].status).toBe('draft');
  });

  it('rejects other kinds of task and unknown exam sessions', async () => {
    const env = makeEnv();
    expect(await codeOf(() => env.services.writing.createSubmission({ taskId: 'rue-p2-001' }))).toBe('NOT_FOUND');
    expect(await codeOf(() => env.services.writing.createSubmission({ taskId: 'writing-p1-001', examSessionId: 99 }))).toBe('NOT_FOUND');
  });

  it('saves the text and detects a stale version', async () => {
    const env = makeEnv();
    const { submission } = env.services.writing.createSubmission({ taskId: 'writing-p1-001' });
    const saved = env.services.writing.saveDraft(submission.id, { text: 'Hello world again', version: 1 }).submission;
    expect(saved).toMatchObject({ text: 'Hello world again', wordCount: 3, version: 2 });
    expect(await codeOf(() => env.services.writing.saveDraft(submission.id, { text: 'Other', version: 1 }))).toBe('STALE_DRAFT');
    expect(await codeOf(() => env.services.writing.saveDraft(submission.id, { text: 'x'.repeat(10001), version: 2 }))).toBe('VALIDATION_ERROR');
    expect(await codeOf(() => env.services.writing.get(404))).toBe('NOT_FOUND');
  });

  it('lists submissions without their text', () => {
    const env = makeEnv();
    env.services.writing.createSubmission({ taskId: 'writing-p1-001' });
    const { items } = env.services.writing.list('writing-p1-001');
    expect(items).toHaveLength(1);
    expect(items[0]).not.toHaveProperty('text');
    expect(env.services.writing.list().items).toHaveLength(0); // drafts are not recent work
  });
});

describe('WritingService submission', () => {
  it('counts the first submission once: XP, sticker and no accuracy for drafts', () => {
    const env = makeEnv();
    const { submission, rewards } = submitted(env);
    expect(submission).toMatchObject({ status: 'submitted', isFirstSubmission: true, wordCount: 150 });
    expect(rewards.items.map((i) => [i.source, i.amount])).toEqual(expect.arrayContaining([['writing_submit', 40], ['writing_in_range', 10]]));
    expect(rewards.sticker).toMatchObject({ taskId: 'writing-p1-001', variant: 'writing' });
    expect(env.adapters.studyDays.get('2026-11-05').tasksCompleted).toBe(1);
    expect(env.adapters.writing.listFirstSubmissions()).toHaveLength(1);
  });

  it('a second submission of the same task is review: less XP and no new first', () => {
    const env = makeEnv();
    submitted(env);
    const { submission, rewards } = submitted(env);
    expect(submission.isFirstSubmission).toBe(false);
    expect(rewards.items.find((i) => i.source === 'writing_submit').amount).toBe(15);
    expect(rewards.sticker).toBeNull();
    expect(env.adapters.writing.listFirstSubmissions()).toHaveLength(1);
  });

  it('gives no range bonus outside 140-190 words', () => {
    const env = makeEnv();
    const { rewards } = submitted(env, 'writing-p1-001', 'Too short.');
    expect(rewards.items.some((i) => i.source === 'writing_in_range')).toBe(false);
  });

  it('rejects empty texts, repeated submissions and stale versions', async () => {
    const env = makeEnv();
    const { submission } = env.services.writing.createSubmission({ taskId: 'writing-p1-001' });
    expect(await codeOf(() => env.services.writing.submit(submission.id, { version: 1 }))).toBe('CONFLICT');
    const saved = env.services.writing.saveDraft(submission.id, { text: WORDS, version: 1 }).submission;
    expect(await codeOf(() => env.services.writing.submit(submission.id, { version: 1 }))).toBe('STALE_DRAFT');
    env.services.writing.submit(submission.id, { version: saved.version });
    expect(await codeOf(() => env.services.writing.submit(submission.id, { version: 9 }))).toBe('CONFLICT');
    expect(await codeOf(() => env.services.writing.saveDraft(submission.id, { text: 'late', version: 9 }))).toBe('CONFLICT');
  });
});

describe('WritingService self-assessment and model', () => {
  it('pays the self-assessment XP only the first time', () => {
    const env = makeEnv();
    const { submission } = submitted(env);
    const first = env.services.writing.selfAssess(submission.id, SCORES);
    expect(first.submission).toMatchObject({ selfScores: SCORES, selfTotal: 14 });
    expect(first.rewards.items.find((i) => i.source === 'writing_self_assess').amount).toBe(10);
    const second = env.services.writing.selfAssess(submission.id, { ...SCORES, content: 5 });
    expect(second.submission.selfTotal).toBe(15);
    expect(second.rewards.items.some((i) => i.source === 'writing_self_assess')).toBe(false);
  });

  it('stores the self-assessment of a blank mock submission but pays no XP', () => {
    const env = makeEnv();
    const { submission } = env.services.writing.createSubmission({ taskId: 'writing-p1-001' });
    const blank = env.services.writing.submit(submission.id, { allowEmpty: true }).submission;
    expect(blank.wordCount).toBe(0);
    const result = env.services.writing.selfAssess(blank.id, SCORES);
    expect(result.submission).toMatchObject({ selfScores: SCORES, selfTotal: 14 });
    expect(result.rewards.items.some((i) => i.source === 'writing_self_assess')).toBe(false);
  });

  it('does not allow assessing a draft', async () => {
    const env = makeEnv();
    const { submission } = env.services.writing.createSubmission({ taskId: 'writing-p1-001' });
    expect(await codeOf(() => env.services.writing.selfAssess(submission.id, SCORES))).toBe('CONFLICT');
  });

  it('shows the model answer only after a first submission', async () => {
    const env = makeEnv();
    expect(await codeOf(() => env.services.writing.modelAnswer('writing-p1-001'))).toBe('MODEL_ANSWER_LOCKED');
    submitted(env);
    const model = env.services.writing.modelAnswer('writing-p1-001');
    expect(model.text).toMatch(/^Many people believe/);
    expect(model.scores).toMatchObject({ content: 5 });
    expect(model.commentaryEs).toMatch(/\S/);
    expect(model.wordCount).toBeGreaterThan(100);
    expect(await codeOf(() => env.services.writing.modelAnswer('rue-p2-001'))).toBe('NOT_FOUND');
  });
});

describe('WritingService AI feedback', () => {
  async function ready(env) {
    const { submission } = submitted(env);
    env.adapters.secrets.setApiKey('sk-ant-test-key-1234567890', 1);
    env.adapters.profile.update({ aiConsentAt: 1 }, 1);
    return submission;
  }

  it('asks for the key, the consent and a submitted text', async () => {
    const env = makeEnv();
    const draft = env.services.writing.createSubmission({ taskId: 'writing-p1-001' }).submission;
    expect(await codeOf(() => env.services.writing.aiFeedback(draft.id))).toBe('CONFLICT');
    const { submission } = submitted(env, 'writing-p2-001');
    expect(await codeOf(() => env.services.writing.aiFeedback(submission.id))).toBe('AI_KEY_MISSING');
    env.adapters.secrets.setApiKey('sk-ant-test-key-1234567890', 1);
    expect(await codeOf(() => env.services.writing.aiFeedback(submission.id))).toBe('AI_CONSENT_REQUIRED');
  });

  it('stores the feedback and logs the request', async () => {
    const env = makeEnv();
    const submission = await ready(env);
    const { submission: done } = await env.services.writing.aiFeedback(submission.id);
    expect(done.ai).toMatchObject({ status: 'done', model: 'claude-opus-5-5', errorCode: null });
    expect(done.ai.feedback.estimatedLevel).toBe('B2');
    expect(env.ai.calls[0].apiKey).toBe('sk-ant-test-key-1234567890');
    expect(env.ai.calls[0].input).toMatchObject({ part: 1, genre: 'essay', targetReader: 'teacher', question: 'Should cities have fewer cars?', wordRange: [140, 190] });
    expect(env.adapters.writing.countAiRequestsForDay('2026-11-05')).toBe(1);
    expect(env.adapters.xp.total()).toBeGreaterThan(0);
  });

  it('keeps the error code when the AI fails and does not give XP for it', async () => {
    const env = makeEnv();
    const submission = await ready(env);
    const xpBefore = env.adapters.xp.total();
    env.ai.next(new AiError('AI_RATE_LIMITED', { retryAfterSeconds: 30 }));
    let failure;
    try {
      await env.services.writing.aiFeedback(submission.id);
    } catch (error) {
      failure = error;
    }
    expect(failure).toMatchObject({ code: 'AI_RATE_LIMITED', details: { retryAfterSeconds: 30 } });
    expect(failure.message).toMatch(/Demasiadas peticiones/);
    expect(env.adapters.writing.get(submission.id)).toMatchObject({ aiStatus: 'error', aiErrorCode: 'AI_RATE_LIMITED' });
    expect(env.adapters.xp.total()).toBe(xpBefore);
    env.ai.next(new Error('boom'));
    expect(await codeOf(() => env.services.writing.aiFeedback(submission.id))).toBe('AI_UNAVAILABLE');
  });

  it('treats a pending correction older than 10 minutes as failed and allows a retry', async () => {
    const env = makeEnv();
    const submission = await ready(env);
    env.adapters.writing.update(submission.id, { aiStatus: 'pending' });
    expect(await codeOf(() => env.services.writing.aiFeedback(submission.id))).toBe('AI_IN_PROGRESS');
    env.clock.advance(11 * 60_000);
    const { submission: done } = await env.services.writing.aiFeedback(submission.id);
    expect(done.ai.status).toBe('done');
  });

  it('refuses a second request while one is running and after 20 a day', async () => {
    const env = makeEnv();
    const submission = await ready(env);
    env.adapters.writing.update(submission.id, { aiStatus: 'pending' });
    expect(await codeOf(() => env.services.writing.aiFeedback(submission.id))).toBe('AI_IN_PROGRESS');
    env.adapters.writing.update(submission.id, { aiStatus: 'none' });
    for (let i = 0; i < 20; i += 1) env.adapters.writing.insertAiRequest({ submissionId: submission.id, requestedAt: 1, dayKey: '2026-11-05', model: 'm', status: 'ok' });
    expect(await codeOf(() => env.services.writing.aiFeedback(submission.id))).toBe('AI_DAILY_LIMIT');
  });
});
