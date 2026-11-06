import { describe, expect, it } from 'vitest';
import { GOAL_BONUS, clampGoal, goalProgress, isValidGoal } from '../../src/domain/daily-goal.js';
import { currentStreak, longestStreak, streakInfo } from '../../src/domain/streak.js';

describe('currentStreak', () => {
  it('is 0 without study days', () => {
    expect(currentStreak([], '2026-11-05')).toBe(0);
  });

  it('counts back from today when today is a study day', () => {
    expect(currentStreak(['2026-11-03', '2026-11-04', '2026-11-05'], '2026-11-05')).toBe(3);
  });

  it('counts back from yesterday when today has no study yet', () => {
    expect(currentStreak(['2026-11-03', '2026-11-04'], '2026-11-05')).toBe(2);
  });

  it('is 0 when neither today nor yesterday were study days', () => {
    expect(currentStreak(['2026-11-02', '2026-11-03'], '2026-11-05')).toBe(0);
  });

  it('stops at a gap', () => {
    expect(currentStreak(['2026-11-01', '2026-11-03', '2026-11-04', '2026-11-05'], '2026-11-05')).toBe(3);
  });

  it('ignores future days (COR-12)', () => {
    expect(currentStreak(['2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07'], '2026-11-05')).toBe(2);
    expect(currentStreak(['2027-01-01'], '2026-11-05')).toBe(0);
  });

  it('ignores duplicates and unsorted input', () => {
    expect(currentStreak(['2026-11-05', '2026-11-04', '2026-11-05', '2026-11-03'], '2026-11-05')).toBe(3);
  });

  it('crosses month and year boundaries and daylight saving days', () => {
    expect(currentStreak(['2025-12-30', '2025-12-31', '2026-01-01'], '2026-01-01')).toBe(3);
    expect(currentStreak(['2026-03-28', '2026-03-29', '2026-03-30'], '2026-03-30')).toBe(3);
    expect(currentStreak(['2026-10-24', '2026-10-25', '2026-10-26'], '2026-10-26')).toBe(3);
  });
});

describe('longestStreak', () => {
  it('is the longest run of consecutive days', () => {
    expect(longestStreak([])).toBe(0);
    expect(longestStreak(['2026-11-01'])).toBe(1);
    expect(longestStreak(['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-10', '2026-10-11'])).toBe(3);
    expect(longestStreak(['2026-10-11', '2026-10-10', '2026-10-10'])).toBe(2);
  });
});

describe('streakInfo', () => {
  it('combines current, longest and whether today extended the streak', () => {
    const days = ['2026-11-04', '2026-11-05'];
    expect(streakInfo(days, '2026-11-05', { xpTodayBefore: 0, xpTodayAfter: 10 })).toEqual({ current: 2, longest: 2, extendedToday: true, studiedToday: true });
    expect(streakInfo(days, '2026-11-05', { xpTodayBefore: 10, xpTodayAfter: 20 }).extendedToday).toBe(false);
    expect(streakInfo(days, '2026-11-05', { xpTodayBefore: 0, xpTodayAfter: 0 }).extendedToday).toBe(false);
  });

  it('reports studiedToday', () => {
    expect(streakInfo(['2026-11-04'], '2026-11-05')).toMatchObject({ current: 1, studiedToday: false, extendedToday: false });
  });
});

describe('daily goal', () => {
  it('validates goals between 10 and 200 in steps of 10', () => {
    expect(isValidGoal(50)).toBe(true);
    expect(isValidGoal(10)).toBe(true);
    expect(isValidGoal(200)).toBe(true);
    expect(isValidGoal(5)).toBe(false);
    expect(isValidGoal(210)).toBe(false);
    expect(isValidGoal(55)).toBe(false);
    expect(isValidGoal('50')).toBe(false);
    expect(clampGoal(7)).toBe(10);
    expect(clampGoal(500)).toBe(200);
    expect(clampGoal(64)).toBe(60);
  });

  it('is met when today XP, without the bonus, reaches the goal', () => {
    expect(GOAL_BONUS).toBe(15);
    expect(goalProgress({ goalXp: 50, todayXp: 49, alreadyMet: false })).toEqual({ goalXp: 50, todayXp: 49, met: false, justMet: false });
    expect(goalProgress({ goalXp: 50, todayXp: 50, alreadyMet: false })).toEqual({ goalXp: 50, todayXp: 50, met: true, justMet: true });
  });

  it('pays the bonus only once a day', () => {
    expect(goalProgress({ goalXp: 50, todayXp: 120, alreadyMet: true })).toMatchObject({ met: true, justMet: false });
  });

  it('does not revoke a bonus already earned when the goal goes up', () => {
    expect(goalProgress({ goalXp: 200, todayXp: 60, alreadyMet: true })).toMatchObject({ met: true, justMet: false });
  });
});
