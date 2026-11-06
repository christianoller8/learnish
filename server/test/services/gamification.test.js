import { describe, expect, it } from 'vitest';
import { makeEnv } from './helpers.js';

const apply = (env, items, ctx = {}) => env.services.gamification.apply(ctx, items);
const item = (source, amount, key) => ({ source, amount, idempotencyKey: key });

describe('GamificationService.apply', () => {
  it('inserts XP, adds it to the day and builds the rewards', () => {
    const env = makeEnv();
    const rewards = env.adapters.uow.transaction(() => apply(env, [item('question_first', 10, 'a:1'), item('question_first', 2, 'a:2')]));
    expect(rewards.xpGained).toBeGreaterThanOrEqual(12);
    expect(rewards.items.slice(0, 2)).toEqual([
      { source: 'question_first', amount: 10, labelEs: 'Pregunta respondida' },
      { source: 'question_first', amount: 2, labelEs: 'Pregunta respondida' },
    ]);
    expect(rewards.level).toMatchObject({ level: 1, leveledUp: false, previousLevel: 1 });
    expect(rewards.streak).toEqual({ current: 1, longest: 1, extendedToday: true, freezes: 0, freezeEarned: false });
    expect(rewards.challengesCompleted).toEqual([]);
    expect(env.adapters.studyDays.get('2026-11-05')).toMatchObject({ activityCount: 1 });
  });

  it('skips duplicated idempotency keys', () => {
    const env = makeEnv();
    apply(env, [item('theory_read', 5, 'theory_read:x')]);
    const again = apply(env, [item('theory_read', 5, 'theory_read:x')]);
    expect(again.items.some((i) => i.source === 'theory_read')).toBe(false);
    expect(env.adapters.xp.total()).toBeLessThan(60);
  });

  it('the first answer unlocks its badge and pays the badge XP', () => {
    const env = makeEnv();
    env.adapters.attempts.createSession({ taskId: 'rue-p2-001', mode: 'practice', examSessionId: null, questionCount: 8, startedAt: 0 });
    env.adapters.attempts.insertAttempt({ questionId: 'rue-p2-001.1', sessionId: 1, taskId: 'rue-p2-001', taskType: 'rue.p2', component: 'use-of-english', mode: 'practice', response: { text: 'to' }, score: 1, maxScore: 1, isCorrect: true, isFirstAttempt: true, answeredAt: 1, dayKey: '2026-11-05' });
    const rewards = apply(env, [item('question_first', 10, 'attempt:1')]);
    expect(rewards.badgesUnlocked.map((b) => b.id)).toEqual(['first-answer']);
    expect(rewards.badgesUnlocked[0]).toMatchObject({ name: 'Primer paso', tier: 'bronze', xp: 25, icon: 'footprints' });
    expect(rewards.items.find((i) => i.source === 'badge')).toMatchObject({ amount: 25, labelEs: 'Insignia desbloqueada: Primer paso' });
    expect(apply(env, [item('question_first', 2, 'attempt:2')]).badgesUnlocked).toEqual([]);
  });

  it('the daily goal pays its bonus once', () => {
    const env = makeEnv();
    const first = apply(env, [item('writing_submit', 40, 'w:1')]);
    expect(first.dailyGoal).toMatchObject({ goalXp: 50, met: false, justMet: false });
    const second = apply(env, [item('question_first', 10, 'q:1')]);
    expect(second.dailyGoal).toMatchObject({ met: true, justMet: true });
    expect(second.items.find((i) => i.source === 'daily_goal').amount).toBe(15);
    const third = apply(env, [item('question_first', 10, 'q:2')]);
    expect(third.dailyGoal).toMatchObject({ met: true, justMet: false });
    expect(third.items.some((i) => i.source === 'daily_goal')).toBe(false);
    expect(env.adapters.studyDays.countGoalMetDays()).toBe(1);
  });

  it('raising the goal later does not revoke the bonus', () => {
    const env = makeEnv();
    apply(env, [item('mock_paper', 60, 'm:1')]);
    env.adapters.profile.update({ dailyGoalXp: 200 }, 0);
    expect(apply(env, [item('question_first', 2, 'q:1')]).dailyGoal.met).toBe(true);
  });

  it('reports a level up', () => {
    const env = makeEnv();
    const rewards = apply(env, [item('legacy_import', 250, 'legacy_import')]);
    expect(rewards.level).toMatchObject({ level: 2, leveledUp: true, previousLevel: 1, title: 'Lector atento' });
  });

  it('level badges unlock without XP', () => {
    const env = makeEnv();
    const rewards = apply(env, [item('legacy_import', 6000, 'legacy_import')]);
    expect(rewards.level.level).toBeGreaterThanOrEqual(10);
    expect(rewards.badgesUnlocked.map((b) => b.id)).toContain('level-10');
  });

  it('adds the counters of the use case to the day', () => {
    const env = makeEnv();
    apply(env, [], { firstScore: 3, firstMax: 4, reviews: 2, tasksCompleted: 1, vocabReviews: 5, minutes: 7.5 });
    expect(env.adapters.studyDays.get('2026-11-05')).toMatchObject({ firstScore: 3, firstMax: 4, reviewCount: 2, tasksCompleted: 1, vocabReviews: 5, minutes: 7.5 });
  });

  it('computes the sticker of a first completion', () => {
    const env = makeEnv();
    const rewards = apply(env, [], { firstCompletion: { taskId: 'rue-p1-001', score: 7, maxScore: 8 } });
    expect(rewards.sticker).toEqual({ number: 1, taskId: 'rue-p1-001', pageId: 'rue.p1', pageTitleEs: 'Reading y Use of English · Parte 1', component: 'reading', score: 7, maxScore: 8, variant: 'reading', isNew: true });
    expect(apply(env, [], { firstCompletion: { taskId: 'unknown', score: 1, maxScore: 1 } }).sticker).toBeNull();
  });

  it('a streak only extends when the day goes from 0 XP to some', () => {
    const env = makeEnv();
    expect(apply(env, [item('theory_read', 5, 'a')]).streak.extendedToday).toBe(true);
    expect(apply(env, [item('theory_read', 5, 'b')]).streak.extendedToday).toBe(false);
    env.clock.advanceDays(1);
    expect(apply(env, [item('theory_read', 5, 'c')]).streak).toEqual({ current: 2, longest: 2, extendedToday: true, freezes: 0, freezeEarned: false });
  });
});

describe('GamificationService views', () => {
  it('overview lists levels, badges with progress, streak, goal and week', () => {
    const env = makeEnv();
    apply(env, [item('theory_read', 5, 'a')]);
    const view = env.services.gamification.overview();
    expect(view.xp).toEqual({ total: 5, today: 5 });
    expect(view.level).toMatchObject({ level: 1, xpForNextLevel: 200, isMax: false });
    expect(view.levels).toHaveLength(20);
    expect(view.badges).toHaveLength(25);
    expect(view.badges.find((b) => b.id === 'answers-100')).toMatchObject({ unlockedAt: null, progress: { current: 0, target: 100 } });
    expect(view.streak).toEqual({ current: 1, longest: 1, studiedToday: true, freezes: { available: 0, max: 2, nextAtStreak: null, frozenDays: [], lastUsedDay: null } });
    expect(view.dailyGoal).toEqual({ goalXp: 50, todayXp: 5, met: false, bonusXp: 15 });
    expect(view.week.from).toBe('2026-11-02');
    expect(view.week.days[3]).toEqual({ date: '2026-11-05', studied: true, goalMet: false, frozen: false });
  });

  it('album marks stickers and the seen flag', () => {
    const env = makeEnv();
    const { session } = env.services.practice.createSession({ taskId: 'rue-p2-001', mode: 'practice' });
    const answers = ['to', 'since', 'how', 'that', 'any', 'for', 'despite', 'whose'].map((text, i) => ({ questionId: `rue-p2-001.${i + 1}`, response: { text } }));
    env.services.practice.submitAnswers(session.id, answers);
    env.services.practice.finishSession(session.id);
    const album = env.services.gamification.album();
    expect(album.total).toBe(19);
    expect(album.obtained).toBe(1);
    const sticker = album.pages.find((p) => p.id === 'rue.p2').stickers[0];
    expect(sticker).toMatchObject({ taskId: 'rue-p2-001', score: 8, maxScore: 8, isNew: true, variant: 'use-of-english' });
    expect(album.recent).toHaveLength(1);
    env.clock.advanceMinutes(5);
    const { albumSeenAt } = env.services.gamification.markAlbumSeen();
    expect(albumSeenAt).toBe(env.clock.now());
    const seen = env.services.gamification.album();
    expect(seen.albumSeenAt).toBe(albumSeenAt);
    expect(seen.pages.find((p) => p.id === 'rue.p2').stickers[0].isNew).toBe(false);
  });

  it('lists recent XP events with labels', () => {
    const env = makeEnv();
    apply(env, [item('theory_read', 5, 'a')]);
    expect(env.services.gamification.listXpEvents(10).items[0]).toMatchObject({ source: 'theory_read', labelEs: 'Ficha de teoría leída', amount: 5 });
  });
});
