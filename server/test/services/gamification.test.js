import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/domain/dates.js';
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
    expect(view.streak).toEqual({ current: 1, longest: 1, studiedToday: true, freezes: { available: 0, max: 2, nextAtStreak: 7, frozenDays: [], lastUsedDay: null } });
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

describe('streak protectors (R11)', () => {
  /** Day n of the scenario: 1 is Wed 2026-10-28, so the 8th is Wed 2026-11-04 and the 9th is Thu 2026-11-05 (same week). */
  const d = (n) => addDays('2026-10-27', n);
  /** Studies on a day: moves the clock there and earns a little XP. */
  const studyOn = (env, day) => {
    env.clock.set(`${day}T10:00:00`);
    return env.adapters.uow.transaction(() => apply(env, [item('theory_read', 5, `theory_read:${day}`)]));
  };
  const idleTo = (env, day) => env.clock.set(`${day}T10:00:00`);

  it('wins a protector at 7 days and another at 14, and stops at 2', () => {
    const env = makeEnv();
    const results = [];
    for (let n = 1; n <= 21; n += 1) results.push(studyOn(env, d(n)));
    expect(results[5].streak).toMatchObject({ current: 6, freezeEarned: false, freezes: 0 });
    expect(results[6].streak).toMatchObject({ current: 7, freezeEarned: true, freezes: 1 });
    expect(results[7].streak).toMatchObject({ current: 8, freezeEarned: false, freezes: 1 });
    expect(results[13].streak).toMatchObject({ current: 14, freezeEarned: true, freezes: 2 });
    expect(results[20].streak).toMatchObject({ current: 21, freezeEarned: false, freezes: 2 });
    expect(env.adapters.streakFreezes.listEarnedDays()).toHaveLength(2);
  });

  it('earns at most one protector per day even if the day is applied again', () => {
    const env = makeEnv();
    for (let n = 1; n <= 7; n += 1) studyOn(env, d(n));
    const again = env.adapters.uow.transaction(() => apply(env, [item('theory_read', 5, 'more')]));
    expect(again.streak).toMatchObject({ extendedToday: false, freezeEarned: false, freezes: 1 });
  });

  it('a protector covers one missed day when the app opens and the streak goes on', () => {
    const env = makeEnv();
    for (let n = 1; n <= 7; n += 1) studyOn(env, d(n));
    idleTo(env, d(9)); // the 8th was skipped
    const view = env.services.gamification.overview();
    expect(view.streak).toMatchObject({ current: 7, studiedToday: false });
    expect(view.streak.freezes).toEqual({ available: 0, max: 2, nextAtStreak: 14, frozenDays: [d(8)], lastUsedDay: d(8) });
    expect(view.week.days.find((day) => day.date === d(8))).toMatchObject({ studied: false, frozen: true });
    expect(view.week.days.find((day) => day.date === d(7))).toMatchObject({ studied: true, frozen: false });
    expect(env.services.gamification.overview().streak.freezes.available).toBe(0); // idempotent
  });

  it('a protected day does not add to the streak and the streak continues after it', () => {
    const env = makeEnv();
    for (let n = 1; n <= 7; n += 1) studyOn(env, d(n));
    const today = studyOn(env, d(9));
    expect(today.streak).toMatchObject({ current: 8, longest: 8, extendedToday: true, freezes: 0 });
    expect(env.adapters.studyDays.get(d(8))).toBeNull();
  });

  it('a gap bigger than the balance breaks the streak and keeps the protector', () => {
    const env = makeEnv();
    for (let n = 1; n <= 7; n += 1) studyOn(env, d(n));
    idleTo(env, d(10)); // 8th and 9th skipped, one protector
    const view = env.services.gamification.overview();
    expect(view.streak).toMatchObject({ current: 0 });
    expect(view.streak.freezes).toMatchObject({ available: 1, frozenDays: [], lastUsedDay: null });
    expect(env.adapters.streakFreezes.listUsedDays()).toEqual([]);
  });

  it('settleStreak reports the days it protected, once', () => {
    const env = makeEnv();
    for (let n = 1; n <= 7; n += 1) studyOn(env, d(n));
    expect(env.services.gamification.settleStreak(d(9))).toEqual({ used: [d(8)] });
    expect(env.services.gamification.settleStreak(d(9))).toEqual({ used: [] });
  });

  it('streak badges use the protected streak', () => {
    const env = makeEnv();
    for (let n = 1; n <= 7; n += 1) studyOn(env, d(n));
    const nextDay = studyOn(env, d(9));
    expect(nextDay.streak.current).toBe(8);
  });
});
