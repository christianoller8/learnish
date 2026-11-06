import { describe, expect, it } from 'vitest';
import { BADGES, badgeProgress, emptyBadgeStats, evaluateBadges } from '../../src/domain/badges.js';

const stats = (patch) => ({ ...emptyBadgeStats(), ...patch });
const earned = (patch, already = []) => evaluateBadges(stats(patch), already);

describe('badge catalogue', () => {
  it('has the 25 badges of ARCHITECTURE §6.6 in table order', () => {
    expect(BADGES).toHaveLength(25);
    expect(BADGES.map((b) => b.id).slice(0, 4)).toEqual(['first-answer', 'streak-3', 'streak-7', 'streak-30']);
    expect(BADGES.at(-1).id).toBe('level-20');
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(25);
  });

  it('has name, description, icon, tier and XP for each', () => {
    for (const badge of BADGES) {
      expect(badge.name, badge.id).toMatch(/\S/);
      expect(badge.descriptionEs, badge.id).toMatch(/\S/);
      expect(badge.icon, badge.id).toMatch(/\S/);
      expect(['bronze', 'silver', 'gold', 'holo']).toContain(badge.tier);
      expect(badge.xp).toBeGreaterThanOrEqual(0);
    }
    expect(BADGES.find((b) => b.id === 'c1-spark')).toMatchObject({ tier: 'holo', xp: 200, icon: 'star', name: 'Chispa C1' });
    expect(BADGES.find((b) => b.id === 'level-10').xp).toBe(0);
    expect(BADGES.find((b) => b.id === 'level-20').xp).toBe(0);
  });
});

describe('evaluateBadges: each badge at its threshold', () => {
  const cases = [
    ['first-answer', { firstAttempts: 1 }, { firstAttempts: 0 }],
    ['streak-3', { streakCurrent: 3 }, { streakCurrent: 2 }],
    ['streak-7', { streakCurrent: 7 }, { streakCurrent: 6 }],
    ['streak-30', { streakCurrent: 30 }, { streakCurrent: 29 }],
    ['goal-7', { goalMetDays: 7 }, { goalMetDays: 6 }],
    ['answers-100', { firstAttempts: 100 }, { firstAttempts: 99 }],
    ['answers-500', { firstAttempts: 500 }, { firstAttempts: 499 }],
    ['sharpshooter', { last10AllCorrect: true }, { last10AllCorrect: false }],
    ['perfect-task', { perfectTaskEvent: true }, { perfectTaskEvent: false }],
    ['kwt-20', { kwtFull: 20 }, { kwtFull: 19 }],
    ['wordform-30', { wordFormationCorrect: 30 }, { wordFormationCorrect: 29 }],
    ['first-writing', { writingSubmitted: 1 }, { writingSubmitted: 0 }],
    ['writing-10', { writingSubmitted: 10 }, { writingSubmitted: 9 }],
    ['all-genres', { genresSubmitted: 5 }, { genresSubmitted: 4 }],
    ['good-ear', { listeningPartsCompleted: 4 }, { listeningPartsCompleted: 3 }],
    ['brave-voice', { recordings: 1 }, { recordings: 0 }],
    ['speaker-all', { speakingPartsAssessed: 4 }, { speakingPartsAssessed: 3 }],
    ['cards-200', { vocabReviews: 200 }, { vocabReviews: 199 }],
    ['errors-25', { errorCardsRetired: 25 }, { errorCardsRetired: 24 }],
    ['theory-5', { minitestsPassed: 5 }, { minitestsPassed: 4 }],
    ['mock-complete', { mocksCompleted: 1 }, { mocksCompleted: 0 }],
    ['b2-ready', { bestMockOverall: 160 }, { bestMockOverall: 159 }],
    ['c1-spark', { bestMockOverall: 180 }, { bestMockOverall: 179 }],
    ['level-10', { level: 10 }, { level: 9 }],
    ['level-20', { level: 20 }, { level: 19 }],
  ];

  it.each(cases)('%s', (id, yes, no) => {
    expect(earned(yes)).toContain(id);
    expect(earned(no)).not.toContain(id);
  });

  it('a null best mock score earns nothing', () => {
    expect(earned({ bestMockOverall: null })).toEqual([]);
  });
});

describe('evaluateBadges', () => {
  it('returns nothing for empty stats', () => {
    expect(earned({})).toEqual([]);
  });

  it('skips already unlocked badges and keeps table order', () => {
    expect(earned({ firstAttempts: 100, streakCurrent: 3 }, ['first-answer'])).toEqual(['streak-3', 'answers-100']);
    expect(earned({ firstAttempts: 100, streakCurrent: 3 })).toEqual(['first-answer', 'streak-3', 'answers-100']);
  });
});

describe('badgeProgress', () => {
  it('shows x of target for counted badges and null for the others', () => {
    const s = stats({ firstAttempts: 42, streakCurrent: 5, level: 4, genresSubmitted: 2 });
    expect(badgeProgress('answers-100', s)).toEqual({ current: 42, target: 100 });
    expect(badgeProgress('streak-7', s)).toEqual({ current: 5, target: 7 });
    expect(badgeProgress('level-10', s)).toEqual({ current: 4, target: 10 });
    expect(badgeProgress('all-genres', s)).toEqual({ current: 2, target: 5 });
    expect(badgeProgress('sharpshooter', s)).toBeNull();
    expect(badgeProgress('b2-ready', s)).toBeNull();
  });

  it('caps the current value at the target', () => {
    expect(badgeProgress('first-answer', stats({ firstAttempts: 50 }))).toEqual({ current: 1, target: 1 });
  });

  it('throws for an unknown badge', () => {
    expect(() => badgeProgress('nope', stats({}))).toThrow(/Unknown badge/);
  });
});
