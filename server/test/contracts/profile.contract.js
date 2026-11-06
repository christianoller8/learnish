import { expect, it } from 'vitest';
import { contractSuite } from './support.js';

/** Contract of ProfileRepository (adapters.profile). */
export function runProfileContract(label, makeAdapters) {
  contractSuite(`ProfileRepository contract: ${label}`, makeAdapters, (use) => {
    it('creates the default profile on first read', () => {
      const { adapters, clock } = use();
      const now = clock.now();
      expect(adapters.profile.get()).toEqual({
        name: '', examDate: null, dailyGoalXp: 50, theme: 'system', motion: 'system', confetti: true, albumSeenAt: null,
        onboardingDone: false, aiConsentAt: null, readingSize: 'm', contrast: 'system', sounds: false, reminderEnabled: false,
        reminderTime: '19:00', speechConsentAt: null, tourDoneAt: null, targetScale: 160, weeklySeenWeek: null, createdAt: now, updatedAt: now,
      });
    });

    it('returns the same profile on later reads', () => {
      const { adapters } = use();
      const first = adapters.profile.get();
      expect(adapters.profile.get()).toEqual(first);
    });

    it('applies a partial patch and stamps updatedAt', () => {
      const { adapters } = use();
      const created = adapters.profile.get().createdAt;
      const updated = adapters.profile.update({ name: 'Chris', examDate: '2027-03-12', dailyGoalXp: 80, theme: 'dark' }, created + 1000);
      expect(updated).toMatchObject({ name: 'Chris', examDate: '2027-03-12', dailyGoalXp: 80, theme: 'dark', motion: 'system', createdAt: created, updatedAt: created + 1000 });
      expect(adapters.profile.get()).toEqual(updated);
    });

    it('stores booleans and nullable fields, and can clear them', () => {
      const { adapters } = use();
      adapters.profile.update({ confetti: false, onboardingDone: true, aiConsentAt: 555, albumSeenAt: 777, examDate: '2027-01-01' }, 10);
      expect(adapters.profile.get()).toMatchObject({ confetti: false, onboardingDone: true, aiConsentAt: 555, albumSeenAt: 777, examDate: '2027-01-01' });
      adapters.profile.update({ aiConsentAt: null, examDate: null, confetti: true }, 20);
      expect(adapters.profile.get()).toMatchObject({ confetti: true, aiConsentAt: null, examDate: null, albumSeenAt: 777, updatedAt: 20 });
    });

    it('stores the v2.1 preferences and can clear the nullable ones', () => {
      const { adapters } = use();
      adapters.profile.update({
        readingSize: 'xl', contrast: 'more', sounds: true, reminderEnabled: true, reminderTime: '07:45', speechConsentAt: 900, tourDoneAt: 901,
        targetScale: 180, weeklySeenWeek: '2026-11-02',
      }, 10);
      expect(adapters.profile.get()).toMatchObject({
        readingSize: 'xl', contrast: 'more', sounds: true, reminderEnabled: true, reminderTime: '07:45', speechConsentAt: 900, tourDoneAt: 901,
        targetScale: 180, weeklySeenWeek: '2026-11-02',
      });
      adapters.profile.update({ speechConsentAt: null, tourDoneAt: null, weeklySeenWeek: null, sounds: false }, 20);
      expect(adapters.profile.get()).toMatchObject({ speechConsentAt: null, tourDoneAt: null, weeklySeenWeek: null, sounds: false, readingSize: 'xl' });
    });

    it('rejects v2.1 values outside the allowed domain', () => {
      const { adapters } = use();
      for (const bad of [{ readingSize: 'xxl' }, { contrast: 'low' }, { reminderTime: '24:00' }, { reminderTime: '7:00' }, { reminderTime: '19:60' }, { targetScale: 170 }]) {
        expect(() => adapters.profile.update(bad, 10), JSON.stringify(bad)).toThrow();
      }
      expect(adapters.profile.get()).toMatchObject({ readingSize: 'm', contrast: 'system', reminderTime: '19:00', targetScale: 160 });
    });

    it('ignores undefined fields in a patch', () => {
      const { adapters } = use();
      adapters.profile.update({ name: 'A' }, 10);
      adapters.profile.update({ name: undefined, theme: 'light' }, 20);
      expect(adapters.profile.get()).toMatchObject({ name: 'A', theme: 'light' });
    });

    it('rejects values outside the allowed domain', () => {
      const { adapters } = use();
      expect(() => adapters.profile.update({ dailyGoalXp: 55 }, 10)).toThrow();
      expect(() => adapters.profile.update({ dailyGoalXp: 5 }, 10)).toThrow();
      expect(() => adapters.profile.update({ theme: 'sepia' }, 10)).toThrow();
      expect(adapters.profile.get().dailyGoalXp).toBe(50);
    });
  });
}
