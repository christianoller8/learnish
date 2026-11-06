// Contracts of the repositories behind gamification: study days, XP events and badges.
import { expect, it } from 'vitest';
import { contractSuite, day } from './support.js';

const xpEvent = (over = {}) => ({
  source: 'question_first', amount: 10, refType: 'attempt', refId: '1', idempotencyKey: 'attempt:1', occurredAt: 1000, dayKey: day(1), ...over,
});

/** Contract of StudyDayRepository (adapters.studyDays). */
export function runStudyDaysContract(label, makeAdapters) {
  contractSuite(`StudyDayRepository contract: ${label}`, makeAdapters, (use) => {
    it('returns null for a day without activity', () => {
      expect(use().adapters.studyDays.get(day(1))).toBeNull();
    });

    it('creates the day on the first addition and sums the next ones', () => {
      const { studyDays } = use().adapters;
      studyDays.addToDay(day(1), { xp: 10, firstScore: 1, firstMax: 2, activities: 1 });
      studyDays.addToDay(day(1), { xp: 5, firstScore: 0.5, firstMax: 1, reviews: 2, tasksCompleted: 1, vocabReviews: 3, minutes: 1.5 });
      studyDays.addToDay(day(1), { minutes: 0.25 });
      expect(studyDays.get(day(1))).toEqual({
        day: day(1), xp: 15, firstScore: 1.5, firstMax: 3, reviewCount: 2, activityCount: 1, tasksCompleted: 1, vocabReviews: 3,
        minutes: 1.75, goalMet: false, legacy: false,
      });
    });

    it('accepts an empty delta by creating a zeroed day', () => {
      const { studyDays } = use().adapters;
      studyDays.addToDay(day(1), {});
      expect(studyDays.get(day(1))).toMatchObject({ xp: 0, firstMax: 0, goalMet: false });
    });

    it('lists the days of a range, ascending and inclusive, skipping days without a row', () => {
      const { studyDays } = use().adapters;
      for (const n of [5, 1, 3, 9]) studyDays.addToDay(day(n), { xp: n });
      expect(studyDays.listRange(day(1), day(5)).map((d) => d.day)).toEqual([day(1), day(3), day(5)]);
      expect(studyDays.listRange(day(6), day(8))).toEqual([]);
      expect(studyDays.listRange(day(9), day(9)).map((d) => d.xp)).toEqual([9]);
    });

    it('lists as studied the days with xp or legacy, ascending', () => {
      const { studyDays } = use().adapters;
      studyDays.addToDay(day(4), { xp: 10 });
      studyDays.addToDay(day(2), { reviews: 1 }); // no xp: not a study day
      studyDays.markLegacyDays([day(1)]);
      expect(studyDays.listStudiedDays()).toEqual([day(1), day(4)]);
    });

    it('marks the goal once and reports whether it changed', () => {
      const { studyDays } = use().adapters;
      studyDays.addToDay(day(1), { xp: 60 });
      expect(studyDays.setGoalMet(day(1))).toBe(true);
      expect(studyDays.setGoalMet(day(1))).toBe(false);
      expect(studyDays.get(day(1)).goalMet).toBe(true);
      expect(studyDays.countGoalMetDays()).toBe(1);
    });

    it('counts the goal days across days', () => {
      const { studyDays } = use().adapters;
      expect(studyDays.countGoalMetDays()).toBe(0);
      for (const n of [1, 2, 3]) studyDays.addToDay(day(n), { xp: 50 });
      studyDays.setGoalMet(day(1));
      studyDays.setGoalMet(day(3));
      expect(studyDays.countGoalMetDays()).toBe(2);
    });

    it('marks legacy days, counting only the days that were not studied before', () => {
      const { studyDays } = use().adapters;
      studyDays.addToDay(day(2), { xp: 10 }); // already studied
      studyDays.addToDay(day(3), { reviews: 1 }); // row without xp: becomes studied
      expect(studyDays.markLegacyDays([day(1), day(2), day(3), day(1)])).toBe(2);
      expect(studyDays.get(day(1))).toMatchObject({ legacy: true, xp: 0 });
      expect(studyDays.get(day(2))).toMatchObject({ legacy: true, xp: 10 });
      expect(studyDays.listStudiedDays()).toEqual([day(1), day(2), day(3)]);
      expect(studyDays.markLegacyDays([day(1), day(2)])).toBe(0);
      expect(studyDays.markLegacyDays([])).toBe(0);
    });
  });
}

/** Contract of XpRepository (adapters.xp). */
export function runXpContract(label, makeAdapters) {
  contractSuite(`XpRepository contract: ${label}`, makeAdapters, (use) => {
    it('starts at zero', () => {
      const { xp } = use().adapters;
      expect(xp.total()).toBe(0);
      expect(xp.totalForDay(day(1))).toBe(0);
      expect(xp.listRecent(5)).toEqual([]);
    });

    it('inserts an event and sums totals overall and per day', () => {
      const { xp } = use().adapters;
      expect(xp.insert(xpEvent())).toBe(true);
      expect(xp.insert(xpEvent({ amount: 6, idempotencyKey: 'attempt:2', dayKey: day(1) }))).toBe(true);
      expect(xp.insert(xpEvent({ amount: 4, idempotencyKey: 'attempt:3', dayKey: day(2) }))).toBe(true);
      expect(xp.total()).toBe(20);
      expect(xp.totalForDay(day(1))).toBe(16);
      expect(xp.totalForDay(day(2))).toBe(4);
      expect(xp.totalForDay(day(3))).toBe(0);
    });

    it('ignores a repeated idempotency key and reports false', () => {
      const { xp } = use().adapters;
      expect(xp.insert(xpEvent())).toBe(true);
      expect(xp.insert(xpEvent({ amount: 99 }))).toBe(false);
      expect(xp.total()).toBe(10);
    });

    it('accepts any number of events without idempotency key', () => {
      const { xp } = use().adapters;
      expect(xp.insert(xpEvent({ idempotencyKey: null, source: 'daily_goal_bonus', refType: null, refId: null }))).toBe(true);
      expect(xp.insert(xpEvent({ idempotencyKey: null, source: 'daily_goal_bonus', refType: null, refId: null }))).toBe(true);
      expect(xp.total()).toBe(20);
    });

    it('lists the most recent events first with all their fields', () => {
      const { xp } = use().adapters;
      xp.insert(xpEvent({ idempotencyKey: 'a', occurredAt: 100 }));
      xp.insert(xpEvent({ idempotencyKey: 'b', occurredAt: 300, refType: null, refId: null }));
      xp.insert(xpEvent({ idempotencyKey: 'c', occurredAt: 200 }));
      const events = xp.listRecent(2);
      expect(events.map((e) => e.idempotencyKey)).toEqual(['b', 'c']);
      expect(events[0]).toEqual({ id: expect.any(Number), source: 'question_first', amount: 10, refType: null, refId: null, idempotencyKey: 'b', occurredAt: 300, dayKey: day(1) });
      expect(xp.listRecent(10)).toHaveLength(3);
    });

    it('refuses a negative amount', () => {
      expect(() => use().adapters.xp.insert(xpEvent({ amount: -1 }))).toThrow();
    });
  });
}

/** Contract of BadgeRepository (adapters.badges). */
export function runBadgesContract(label, makeAdapters) {
  contractSuite(`BadgeRepository contract: ${label}`, makeAdapters, (use) => {
    it('has no badges at first', () => {
      expect(use().adapters.badges.listUnlocked()).toEqual([]);
    });

    it('unlocks a badge once', () => {
      const { badges } = use().adapters;
      expect(badges.unlock('first-steps', 100, { attemptId: 1 })).toBe(true);
      expect(badges.unlock('first-steps', 200, { attemptId: 2 })).toBe(false);
      expect(badges.listUnlocked()).toEqual([{ badgeId: 'first-steps', unlockedAt: 100 }]);
    });

    it('lists the badges ordered by unlock time', () => {
      const { badges } = use().adapters;
      badges.unlock('b', 200, {});
      badges.unlock('a', 300, {});
      badges.unlock('c', 100, {});
      expect(badges.listUnlocked().map((b) => b.badgeId)).toEqual(['c', 'b', 'a']);
    });
  });
}
