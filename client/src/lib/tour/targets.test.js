import { describe, expect, it } from 'vitest';
import { TOUR_TARGETS, tourAttr } from './targets.js';

describe('tour targets', () => {
  it('names the targets used by the guided tour', () => {
    expect(TOUR_TARGETS).toEqual({ search: 'search', streak: 'streak', xp: 'xp', homePlan: 'home-plan', homeChallenges: 'home-challenges' });
  });

  it('builds the data attribute for a target', () => {
    expect(tourAttr(TOUR_TARGETS.homePlan)).toEqual({ 'data-tour': 'home-plan' });
    expect(tourAttr('xp')).toEqual({ 'data-tour': 'xp' });
  });
});
