import { describe, expect, it } from 'vitest';
import { GOAL_BONUS, clampGoal, goalProgress, isValidGoal } from '../../src/domain/daily-goal.js';
import { FREEZE_EVERY, FREEZE_MAX, currentStreak, longestStreak, nextFreezeAtStreak, planFreezes, shouldEarnFreeze, streakInfo } from '../../src/domain/streak.js';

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

describe('streak protectors (R11)', () => {
  const d = (n) => `2026-11-${String(n).padStart(2, '0')}`;
  const run = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => d(from + i));

  it('exposes the constants of the spec', () => {
    expect(FREEZE_MAX).toBe(2);
    expect(FREEZE_EVERY).toBe(7);
  });

  describe('currentStreak and longestStreak with frozen days', () => {
    it('a frozen day joins two runs without adding to the count', () => {
      const studied = [d(1), d(2), d(3), d(5), d(6)];
      expect(currentStreak(studied, d(6), [d(4)])).toBe(5);
      expect(currentStreak(studied, d(6))).toBe(2);
      expect(longestStreak(studied, [d(4)])).toBe(5);
      expect(longestStreak(studied)).toBe(3);
    });

    it('keeps the streak alive when yesterday was protected and today has no study yet', () => {
      expect(currentStreak([d(2), d(3), d(4)], d(6), [d(5)])).toBe(3);
    });

    it('is 0 when only a frozen day remains', () => {
      expect(currentStreak([], d(6), [d(5)])).toBe(0);
    });

    it('does not count a frozen day as the end of the run when today is not studied and yesterday is uncovered', () => {
      expect(currentStreak([d(1), d(2)], d(6), [d(2)])).toBe(0);
    });

    it('ignores frozen days in the future', () => {
      expect(currentStreak([d(4), d(5)], d(5), [d(6), d(7)])).toBe(2);
    });
  });

  describe('streakInfo', () => {
    it('uses the protected days', () => {
      const info = streakInfo([d(1), d(2), d(4), d(5)], d(5), { frozen: [d(3)], xpTodayBefore: 0, xpTodayAfter: 5 });
      expect(info).toEqual({ current: 4, longest: 4, extendedToday: true, studiedToday: true });
    });
  });

  describe('shouldEarnFreeze', () => {
    it.each([
      [{ current: 7, extendedToday: true, balance: 0 }, true],
      [{ current: 14, extendedToday: true, balance: 1 }, true],
      [{ current: 14, extendedToday: true, balance: 2 }, false],
      [{ current: 7, extendedToday: false, balance: 0 }, false],
      [{ current: 6, extendedToday: true, balance: 0 }, false],
      [{ current: 8, extendedToday: true, balance: 0 }, false],
      [{ current: 0, extendedToday: true, balance: 0 }, false],
    ])('%j -> %s', (input, expected) => {
      expect(shouldEarnFreeze(input)).toBe(expected);
    });
  });

  describe('nextFreezeAtStreak', () => {
    it.each([
      [0, 0, 7],
      [6, 0, 7],
      [7, 1, 14],
      [13, 1, 14],
      [14, 1, 21],
      [13, 2, null],
    ])('streak %i with %i saved -> %s', (current, balance, expected) => {
      expect(nextFreezeAtStreak(current, balance)).toBe(expected);
    });
  });

  describe('planFreezes', () => {
    it('spends nothing without a previous study day', () => {
      expect(planFreezes({ studied: [], frozen: [], today: d(10), balance: 2 })).toEqual([]);
    });

    it('spends nothing when yesterday is covered', () => {
      expect(planFreezes({ studied: run(1, 9), frozen: [], today: d(10), balance: 2 })).toEqual([]);
      expect(planFreezes({ studied: run(1, 8), frozen: [d(9)], today: d(10), balance: 1 })).toEqual([]);
    });

    it('protects a one-day gap with exactly enough balance', () => {
      expect(planFreezes({ studied: run(1, 8), frozen: [], today: d(10), balance: 1 })).toEqual([d(9)]);
    });

    it('protects a two-day gap with a balance of 2', () => {
      expect(planFreezes({ studied: run(1, 7), frozen: [], today: d(10), balance: 2 })).toEqual([d(8), d(9)]);
    });

    it('keeps the protectors and lets the streak break when the gap is bigger than the balance', () => {
      expect(planFreezes({ studied: run(1, 7), frozen: [], today: d(10), balance: 1 })).toEqual([]);
      expect(planFreezes({ studied: run(1, 6), frozen: [], today: d(10), balance: 2 })).toEqual([]);
    });

    it('spends nothing without balance', () => {
      expect(planFreezes({ studied: run(1, 8), frozen: [], today: d(10), balance: 0 })).toEqual([]);
    });

    it('is idempotent once the days are recorded as used', () => {
      const first = planFreezes({ studied: run(1, 8), frozen: [], today: d(10), balance: 1 });
      expect(planFreezes({ studied: run(1, 8), frozen: first, today: d(10), balance: 0 })).toEqual([]);
    });

    it('does not protect a gap that follows a run with no study days', () => {
      expect(planFreezes({ studied: [], frozen: [d(3)], today: d(5), balance: 2 })).toEqual([]);
    });

    it('ignores today and future study days when finding the last covered day', () => {
      expect(planFreezes({ studied: [...run(1, 8), d(10)], frozen: [], today: d(10), balance: 1 })).toEqual([d(9)]);
      expect(planFreezes({ studied: [...run(1, 8), d(12)], frozen: [], today: d(10), balance: 1 })).toEqual([d(9)]);
    });

    it('crosses a month boundary', () => {
      expect(planFreezes({ studied: ['2026-10-30', '2026-10-31'], frozen: [], today: '2026-11-02', balance: 1 })).toEqual(['2026-11-01']);
    });
  });
});
