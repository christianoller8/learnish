import { describe, expect, it } from 'vitest';
import { makeEnv } from './helpers.js';

// Fake clock default: Thursday 2026-11-05, so the week is Monday 2026-11-02 to Sunday 2026-11-08.
const WEEK = '2026-11-02';

const attemptInput = (n, sessionId, over = {}) => ({
  questionId: `rue-p2-001.${(n % 8) + 1}`, sessionId, taskId: 'rue-p2-001', taskType: 'rue.p2', component: 'use-of-english', mode: 'practice',
  response: { text: 'to' }, score: 1, maxScore: 1, isCorrect: true, isFirstAttempt: n < 8, answeredAt: n, dayKey: '2026-11-05', ...over,
});

/** `count` attempts, eight per session (a question can be answered once per session). */
function seedAttempts(env, count, over = {}) {
  let sessionId = null;
  for (let n = 0; n < count; n += 1) {
    if (n % 8 === 0) sessionId = env.adapters.attempts.createSession({ taskId: 'rue-p2-001', mode: 'practice', examSessionId: null, questionCount: 8, startedAt: 0 });
    env.adapters.attempts.insertAttempt(attemptInput(n, typeof sessionId === 'object' ? sessionId.id : sessionId, over));
  }
}

const custom = (env, items) => env.adapters.challenges.createWeek(WEEK, items.map((item, i) => ({ slot: i + 1, params: {}, xp: 60, ...item })), 1);
const apply = (env, key = 'k') => env.adapters.uow.transaction(() => env.services.gamification.apply({}, [{ source: 'theory_read', amount: 5, idempotencyKey: key }]));

describe('ChallengeService.week', () => {
  it('creates three challenges for the current week the first time and never changes them', () => {
    const env = makeEnv();
    const first = env.services.challenges.week();
    expect(first).toMatchObject({ weekStart: WEEK, weekEnd: '2026-11-08', daysLeft: 3 });
    expect(first.items).toHaveLength(3);
    expect(first.items.map((i) => i.slot)).toEqual([1, 2, 3]);
    for (const item of first.items) {
      expect(item).toMatchObject({ weekStart: WEEK, xp: 60, progress: 0, completedAt: null });
      expect(item.titleEs.length).toBeGreaterThan(5);
      expect(item.descriptionEs.length).toBeGreaterThan(5);
    }
    env.clock.advanceDays(1);
    expect(env.services.challenges.week().items.map((i) => i.kind)).toEqual(first.items.map((i) => i.kind));
    expect(env.adapters.challenges.getWeek(WEEK)).toHaveLength(3);
  });

  it('a new week gets its own challenges, sized from the previous week', () => {
    const env = makeEnv();
    seedAttempts(env, 100);
    env.services.challenges.week();
    env.clock.advanceDays(7);
    const next = env.services.challenges.week();
    expect(next.weekStart).toBe('2026-11-09');
    expect(next.daysLeft).toBe(3);
    const volume = next.items[0];
    // week index 149 (odd) -> minutes; 148 (even) -> answers
    expect(volume.kind).toBe('minutes');
    expect(volume.target).toBe(60);
  });

  it('answers target grows 15 % over the previous week on even weeks', () => {
    const env = makeEnv();
    env.clock.set('2026-11-09T10:00:00');
    seedAttempts(env, 100, { dayKey: '2026-11-10' });
    env.clock.set('2026-11-16T10:00:00'); // week index 150 (even)
    const volume = env.services.challenges.week().items[0];
    expect(volume).toMatchObject({ kind: 'answers', target: 120 });
  });

  it('names the focus component in the second challenge', () => {
    const env = makeEnv();
    const second = env.services.challenges.week().items[1];
    expect(['component_answers', 'writing_submit', 'speaking_assess']).toContain(second.kind);
    if (second.kind === 'component_answers') expect(['reading', 'use-of-english', 'listening']).toContain(second.component);
    else expect(second.component).toBeNull();
  });

  it('reports progress capped at the target', () => {
    const env = makeEnv();
    custom(env, [{ kind: 'answers', target: 5 }, { kind: 'vocab_reviews', target: 60 }, { kind: 'writing_submit', target: 1 }]);
    seedAttempts(env, 8);
    const [answers] = env.services.challenges.week().items;
    expect(answers).toMatchObject({ kind: 'answers', target: 5, progress: 5 });
  });
});

describe('Challenges completed inside GamificationService.apply', () => {
  it('completes a reached challenge once, pays 60 XP and reports it', () => {
    const env = makeEnv();
    custom(env, [{ kind: 'answers', target: 3 }, { kind: 'vocab_reviews', target: 60 }, { kind: 'writing_submit', target: 1 }]);
    seedAttempts(env, 3);
    const rewards = apply(env, 'a');
    expect(rewards.challengesCompleted).toEqual([{ weekStart: WEEK, slot: 1, kind: 'answers', titleEs: 'Responde 3 preguntas', xp: 60 }]);
    expect(rewards.items.find((i) => i.source === 'weekly_challenge')).toMatchObject({ amount: 60, labelEs: expect.stringContaining('Reto semanal superado') });
    expect(rewards.xpGained).toBeGreaterThanOrEqual(65);
    expect(env.adapters.challenges.getWeek(WEEK)[0].completedAt).toBe(env.clock.now());
    expect(env.adapters.xp.listRecent(20).filter((e) => e.source === 'weekly_challenge')).toHaveLength(1);

    const again = apply(env, 'b');
    expect(again.challengesCompleted).toEqual([]);
    expect(again.items.some((i) => i.source === 'weekly_challenge')).toBe(false);
    expect(env.adapters.xp.listRecent(20).filter((e) => e.source === 'weekly_challenge')).toHaveLength(1);
  });

  it('challenge XP counts towards the daily goal', () => {
    const env = makeEnv();
    custom(env, [{ kind: 'answers', target: 1 }, { kind: 'vocab_reviews', target: 60 }, { kind: 'writing_submit', target: 1 }]);
    seedAttempts(env, 1);
    const rewards = apply(env, 'a'); // 5 XP + 60 XP of the challenge, goal is 50
    expect(rewards.dailyGoal).toMatchObject({ met: true, justMet: true });
  });

  it('creates the week on the first apply when nobody asked for it', () => {
    const env = makeEnv();
    apply(env, 'a');
    expect(env.adapters.challenges.getWeek(WEEK)).toHaveLength(3);
  });

  it('completes several challenges in one operation', () => {
    const env = makeEnv();
    custom(env, [{ kind: 'answers', target: 1 }, { kind: 'component_answers', target: 1, params: { component: 'use-of-english' } }, { kind: 'vocab_reviews', target: 60 }]);
    seedAttempts(env, 2);
    expect(apply(env, 'a').challengesCompleted.map((c) => c.slot)).toEqual([1, 2]);
  });

  it('a goal-days challenge completes when the goal is met in the same operation', () => {
    const env = makeEnv();
    custom(env, [{ kind: 'vocab_reviews', target: 60 }, { kind: 'writing_submit', target: 1 }, { kind: 'goal_days', target: 1 }]);
    const rewards = env.adapters.uow.transaction(() => env.services.gamification.apply({}, [{ source: 'writing_submit', amount: 60, idempotencyKey: 'w' }]));
    expect(rewards.dailyGoal.justMet).toBe(true);
    expect(rewards.challengesCompleted.map((c) => c.kind)).toEqual(['goal_days']);
  });

  it('does not create or complete challenges for a legacy import', () => {
    const env = makeEnv();
    env.adapters.uow.transaction(() => env.services.gamification.apply({ xpDay: '2026-10-01', skipStreakBadges: true }, [{ source: 'legacy_import', amount: 100, idempotencyKey: 'legacy' }]));
    expect(env.adapters.challenges.getWeek(WEEK)).toEqual([]);
  });
});

describe('ChallengeService.history', () => {
  it('lists the weeks, newest first', () => {
    const env = makeEnv();
    custom(env, [{ kind: 'answers', target: 1 }, { kind: 'vocab_reviews', target: 60 }, { kind: 'writing_submit', target: 1 }]);
    seedAttempts(env, 1);
    apply(env, 'a');
    expect(env.services.challenges.history(8)).toEqual({ items: [{ weekStart: WEEK, total: 3, completed: 1, xp: 60 }] });
  });
});

describe('Challenges in the weekly summary', () => {
  it('counts the challenges of the week and the ones completed', () => {
    const env = makeEnv();
    custom(env, [{ kind: 'answers', target: 1 }, { kind: 'vocab_reviews', target: 60 }, { kind: 'writing_submit', target: 1 }]);
    seedAttempts(env, 1);
    apply(env, 'a');
    env.clock.set('2026-11-12T10:00:00');
    expect(env.services.progress.weekly('2026-11-02').challenges).toEqual({ completed: 1, total: 3 });
  });
});
