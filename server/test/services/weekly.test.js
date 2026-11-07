// R11 of MEJORAS: the weekly summary.
import { describe, expect, it } from 'vitest';
import { allCorrect, allWrong } from './helpers.js';
import { at, makeEnv, practice } from './mock-helpers.js';

const codeOf = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.code;
  }
  return null;
};

describe('ProgressService.weekly (R11)', () => {
  /** Studies in the week of Mon 2026-11-02 and moves the clock to the next Thursday. */
  function studyWeek(env) {
    at(env, '2026-11-03');
    practice(env, 'rue-p2-001', allCorrect('rue-p2-001'));
    at(env, '2026-11-12');
  }

  it('summarises the last finished week by default', () => {
    const env = makeEnv();
    studyWeek(env);
    const week = env.services.progress.weekly();
    expect(week).toMatchObject({
      weekStart: '2026-11-02',
      weekEnd: '2026-11-08',
      studiedDays: 1,
      frozenDays: 0,
      goalMetDays: 1,
      firstAttempts: { count: 8, accuracy: 1 },
      previous: null,
      stickers: 1,
    });
    expect(week.xp).toBeGreaterThan(80);
    expect(week.components).toEqual([{ id: 'use-of-english', count: 8, accuracy: 1 }]);
    expect(week.badges.map((b) => b.id)).toContain('first-answer');
    expect(week.badges[0]).toEqual({ id: expect.any(String), name: expect.any(String), tier: expect.any(String) });
    expect(week.challenges.completed).toBe(0);
    expect(week.headlineEs).toBe(`Semana del 2 al 8 de noviembre: 1 día de estudio, ${week.xp} XP y 100 % de acierto.`);
  });

  it('compares with the week before', () => {
    const env = makeEnv();
    at(env, '2026-10-28');
    practice(env, 'rue-p1-001', allWrong('rue-p1-001'));
    studyWeek(env);
    const week = env.services.progress.weekly('2026-11-02');
    expect(week.previous).toMatchObject({ firstAttempts: 8, accuracy: 0 });
    expect(week.previous.xp).toBeGreaterThan(0);
    expect(week.headlineEs).toContain('(+100 puntos)');
  });

  it('an empty week is all zeros', () => {
    const env = makeEnv();
    at(env, '2026-11-12');
    expect(env.services.progress.weekly()).toMatchObject({ studiedDays: 0, xp: 0, firstAttempts: { count: 0, accuracy: 0 }, components: [], stickers: 0, badges: [], previous: null });
  });

  it('counts protected days', () => {
    const env = makeEnv();
    env.adapters.streakFreezes.use(['2026-11-04'], 1);
    at(env, '2026-11-12');
    expect(env.services.progress.weekly().frozenDays).toBe(1);
  });

  it('rejects a week that is not a Monday, has not ended or is not a date', () => {
    const env = makeEnv();
    at(env, '2026-11-12');
    expect(codeOf(() => env.services.progress.weekly('2026-11-03'))).toBe('VALIDATION_ERROR');
    expect(codeOf(() => env.services.progress.weekly('2026-11-09'))).toBe('VALIDATION_ERROR');
    expect(codeOf(() => env.services.progress.weekly('2026-02-30'))).toBe('VALIDATION_ERROR');
    expect(codeOf(() => env.services.progress.weekly('2026-11-02'))).toBeNull();
  });
});
