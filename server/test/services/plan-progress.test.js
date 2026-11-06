import { describe, expect, it } from 'vitest';
import { allCorrect, allWrong, makeEnv } from './helpers.js';

function practice(env, taskId, answers) {
  const { session } = env.services.practice.createSession({ taskId, mode: 'practice' });
  env.services.practice.submitAnswers(session.id, answers);
  return env.services.practice.finishSession(session.id);
}

describe('PlanService', () => {
  it('builds the plan once a day and keeps it stable', () => {
    const env = makeEnv();
    const first = env.services.plan.today();
    expect(first).toMatchObject({ date: '2026-11-05', phase: 'no-date', daysToExam: null, generatedAt: env.clock.now() });
    expect(first.items.length).toBeGreaterThan(0);
    expect(first.items.length).toBeLessThanOrEqual(6);
    for (const item of first.items) {
      expect(item).toMatchObject({ progress: 0, done: false });
      expect(item).toHaveProperty('albumNumber');
      expect(item).toHaveProperty('stickerObtained');
      expect(item).not.toHaveProperty('ref');
    }
    env.clock.advanceMinutes(30);
    const again = env.services.plan.today();
    expect(again.generatedAt).toBe(first.generatedAt);
    expect(again.items.map((i) => i.id)).toEqual(first.items.map((i) => i.id));
  });

  it('numbers the album slot of task items', () => {
    const env = makeEnv();
    const task = env.services.plan.today().items.find((i) => i.kind === 'practice-task');
    expect(task.albumNumber).toBeGreaterThan(0);
    expect(task.stickerObtained).toBe(false);
  });

  it('marks a practice item done after finishing that task today', () => {
    const env = makeEnv();
    const item = env.services.plan.today().items.find((i) => i.kind === 'practice-task');
    const taskId = item.id.replace('practice-task:', '');
    const answers = env.adapters.content.listQuestions(taskId).map((q) => ({ questionId: q.id, response: q.key.kind === 'choice' ? { choice: q.key.answer } : { text: q.key.answers[0] } }));
    practice(env, taskId, answers);
    const after = env.services.plan.today().items.find((i) => i.id === item.id);
    expect(after).toMatchObject({ progress: 1, done: true, stickerObtained: true });
  });

  it('includes error review once mistakes are due', () => {
    const env = makeEnv();
    practice(env, 'rue-p2-001', allWrong('rue-p2-001'));
    env.clock.advanceDays(1);
    const item = env.services.plan.today().items.find((i) => i.kind === 'srs-errors');
    expect(item).toMatchObject({ target: 8, route: '/review/errors/play', progress: 0, done: false });
    const [{ cardId }] = env.services.review.errorQueue(20).items;
    env.services.review.answerError(cardId, { text: 'to' });
    expect(env.services.plan.today().items.find((i) => i.kind === 'srs-errors').progress).toBe(1);
  });

  it('on exam day suggests only the guide and rest', () => {
    const env = makeEnv();
    env.adapters.profile.update({ examDate: '2026-11-05' }, 0);
    const plan = env.services.plan.today();
    expect(plan.phase).toBe('exam-day');
    expect(plan.items.map((i) => i.kind)).toEqual(['guide-review', 'rest']);
    expect(plan.items[0].route).toBe('/theory/guide-writing');
  });

  it('regenerating keeps the items already done', () => {
    const env = makeEnv();
    const items = env.services.plan.today().items;
    const item = items.find((i) => i.kind === 'practice-task');
    const taskId = item.id.replace('practice-task:', '');
    practice(env, taskId, env.adapters.content.listQuestions(taskId).map((q) => ({ questionId: q.id, response: q.key.kind === 'choice' ? { choice: q.key.answer } : { text: q.key.answers[0] } })));
    env.clock.advanceMinutes(10);
    const regenerated = env.services.plan.regenerate();
    expect(regenerated.generatedAt).toBe(env.clock.now());
    expect(regenerated.items[0]).toMatchObject({ id: item.id, done: true });
    expect(regenerated.items.length).toBeLessThanOrEqual(6);
    expect(env.services.plan.today().items.map((i) => i.id)).toEqual(regenerated.items.map((i) => i.id));
  });

  it('suggests the theory of the topic with most mistakes', () => {
    const env = makeEnv();
    const { session } = env.services.practice.createSession({ taskId: 'mt-conditionals', mode: 'minitest' });
    env.services.practice.submitAnswers(session.id, env.adapters.content.listQuestions('mt-conditionals').map((q) => ({ questionId: q.id, response: q.key.kind === 'choice' ? { choice: 99 } : { text: 'zzz' } })));
    env.services.practice.finishSession(session.id);
    const plan = env.services.plan.today();
    expect(plan.items.some((i) => i.id === 'theory-topic:grammar-conditionals')).toBe(true);
  });
});

describe('ProgressService', () => {
  it('has no data at the start', () => {
    const env = makeEnv();
    const summary = env.services.progress.summary();
    expect(summary.components.map((c) => [c.id, c.count, c.estimatedScale])).toEqual([
      ['reading', 0, null], ['use-of-english', 0, null], ['writing', 0, null], ['listening', 0, null], ['speaking', 0, null],
    ]);
    expect(summary).toMatchObject({ windowDays: null, weakest: null, mocks: [], totals: { firstAttempts: 0, tasksCompleted: 0, mocksCompleted: 0 } });
    expect(summary.components[0].labelEs).toBe('Reading');
  });

  it('only first attempts count, split by component and type', () => {
    const env = makeEnv();
    practice(env, 'rue-p2-001', allCorrect('rue-p2-001'));
    practice(env, 'rue-p1-001', allWrong('rue-p1-001'));
    practice(env, 'rue-p1-001', allCorrect('rue-p1-001')); // repeat: review only
    const summary = env.services.progress.summary();
    const byId = Object.fromEntries(summary.components.map((c) => [c.id, c]));
    expect(byId['use-of-english']).toMatchObject({ accuracy: 1, count: 8 });
    expect(byId.reading).toMatchObject({ accuracy: 0, count: 8 });
    expect(summary.types.find((t) => t.type === 'rue.p2')).toMatchObject({ component: 'use-of-english', accuracy: 1, count: 8, tasksCompleted: 1, tasksTotal: 1, titleEs: 'Parte 2 · Cloze abierto' });
    expect(summary.totals).toMatchObject({ firstAttempts: 16, tasksCompleted: 3 });
    expect(summary.totals.reviewAnswers).toBe(8);
    expect(summary.weakest).toMatchObject({ component: 'reading', type: 'rue.p1', recentAccuracy: 0, recentCount: 8 });
  });

  it('uses self-assessments for Writing and Speaking', () => {
    const env = makeEnv();
    const { submission } = env.services.writing.createSubmission({ taskId: 'writing-p1-001' });
    const saved = env.services.writing.saveDraft(submission.id, { text: 'Some text', version: 1 }).submission;
    env.services.writing.submit(saved.id, { version: saved.version });
    env.services.writing.selfAssess(saved.id, { content: 5, communicativeAchievement: 5, organisation: 5, language: 5 });
    env.services.speaking.createAssessment({ taskId: 'speaking-p1-001', scores: { grammarVocabulary: 5, discourseManagement: 5, pronunciation: 5, interactiveCommunication: 5, globalAchievement: 5 } });
    const byId = Object.fromEntries(env.services.progress.summary().components.map((c) => [c.id, c]));
    expect(byId.writing).toMatchObject({ accuracy: 1, count: 1, estimatedScale: 190, averageCriterion: 5 });
    expect(byId.speaking).toMatchObject({ accuracy: 1, count: 1, estimatedScale: 190, averageCriterion: 5 });
  });

  it('limits the window by days', () => {
    const env = makeEnv();
    practice(env, 'rue-p2-001', allCorrect('rue-p2-001'));
    env.clock.advanceDays(10);
    expect(env.services.progress.summary(30).components[1].count).toBe(8);
    const recent = env.services.progress.summary(5);
    expect(recent.windowDays).toBe(5);
    expect(recent.components[1].count).toBe(0);
  });

  it('fills the history with contiguous days', () => {
    const env = makeEnv();
    practice(env, 'rue-p2-001', allCorrect('rue-p2-001'));
    env.clock.advanceDays(2);
    const { days } = env.services.progress.history(4);
    expect(days.map((d) => d.date)).toEqual(['2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07']);
    expect(days[1]).toMatchObject({ date: '2026-11-05', firstScore: 8, firstMax: 8, accuracy: 1, studied: true });
    expect(days[1].xp).toBeGreaterThan(0);
    expect(days[3]).toMatchObject({ xp: 0, studied: false, accuracy: 0, goalMet: false });
  });
});
