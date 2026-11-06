import { expect, it } from 'vitest';
import { contractSuite, day } from './support.js';

/** Contract of StreakFreezeRepository (adapters.streakFreezes). */
export function runStreakFreezesContract(label, makeAdapters) {
  contractSuite(`StreakFreezeRepository contract: ${label}`, makeAdapters, (use) => {
    it('starts empty', () => {
      const { streakFreezes } = use().adapters;
      expect(streakFreezes.listEarnedDays()).toEqual([]);
      expect(streakFreezes.listUsedDays()).toEqual([]);
      expect(streakFreezes.balance()).toBe(0);
    });

    it('earns one protector per day', () => {
      const { streakFreezes } = use().adapters;
      expect(streakFreezes.earn(day(7), 100)).toBe(true);
      expect(streakFreezes.earn(day(7), 200)).toBe(false);
      expect(streakFreezes.earn(day(14), 300)).toBe(true);
      expect(streakFreezes.listEarnedDays()).toEqual([day(7), day(14)]);
      expect(streakFreezes.balance()).toBe(2);
    });

    it('lists days ascending whatever the insertion order', () => {
      const { streakFreezes } = use().adapters;
      streakFreezes.earn(day(14), 1);
      streakFreezes.earn(day(7), 2);
      expect(streakFreezes.listEarnedDays()).toEqual([day(7), day(14)]);
      streakFreezes.use([day(20), day(18)], 3);
      expect(streakFreezes.listUsedDays()).toEqual([day(18), day(20)]);
    });

    it('spends protectors on the given days and reports how many it inserted', () => {
      const { streakFreezes } = use().adapters;
      streakFreezes.earn(day(7), 1);
      streakFreezes.earn(day(14), 2);
      expect(streakFreezes.use([day(15), day(16)], 3)).toBe(2);
      expect(streakFreezes.balance()).toBe(0);
      expect(streakFreezes.use([], 4)).toBe(0);
    });

    it('does not spend the same day twice', () => {
      const { streakFreezes } = use().adapters;
      streakFreezes.earn(day(7), 1);
      streakFreezes.earn(day(14), 2);
      expect(streakFreezes.use([day(15)], 3)).toBe(1);
      expect(streakFreezes.use([day(15), day(16)], 4)).toBe(1);
      expect(streakFreezes.listUsedDays()).toEqual([day(15), day(16)]);
    });

    it('never reports a negative balance', () => {
      const { streakFreezes } = use().adapters;
      streakFreezes.use([day(3)], 1);
      expect(streakFreezes.balance()).toBe(0);
    });

    it('keeps earned and used days independent', () => {
      const { streakFreezes } = use().adapters;
      streakFreezes.earn(day(7), 1);
      streakFreezes.use([day(7)], 2);
      expect(streakFreezes.listEarnedDays()).toEqual([day(7)]);
      expect(streakFreezes.listUsedDays()).toEqual([day(7)]);
    });
  });
}
