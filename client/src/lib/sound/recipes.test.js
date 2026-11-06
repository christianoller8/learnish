import { describe, expect, it } from 'vitest';
import { CELEBRATION_SOUNDS, MASTER_GAIN, SOUND_NAMES, getRecipe } from './recipes.js';

describe('sound recipes', () => {
  it('defines every named sound with a full recipe', () => {
    expect(SOUND_NAMES).toEqual(['correct', 'partial', 'wrong', 'sticker', 'badge', 'challenge', 'goal', 'streak', 'freeze', 'levelUp']);
    expect(MASTER_GAIN).toBe(0.12);
    for (const name of SOUND_NAMES) {
      const steps = getRecipe(name, false);
      expect(steps.length).toBeGreaterThan(0);
      for (const step of steps) {
        expect(step.at).toBeGreaterThanOrEqual(0);
        expect(step.dur).toBeGreaterThan(0);
        expect(['tone', 'noise']).toContain(step.kind);
        if (step.kind === 'tone') {
          expect(['sine', 'triangle', 'square', 'sawtooth']).toContain(step.wave);
          expect(step.from).toBeGreaterThan(0);
        }
      }
    }
  });

  it('follows the R14 table for the answer sounds', () => {
    const correct = getRecipe('correct', false);
    expect(correct).toHaveLength(2);
    expect(correct.map((s) => s.from)).toEqual([660, 880]);
    expect(correct.every((s) => s.wave === 'sine' && s.dur === 0.07)).toBe(true);
    expect(getRecipe('partial', false)).toEqual([expect.objectContaining({ wave: 'sine', from: 520, dur: 0.09 })]);
    expect(getRecipe('wrong', false)).toEqual([expect.objectContaining({ wave: 'triangle', from: 220, to: 180, dur: 0.18 })]);
  });

  it('plays the answer sounds the same with reduced motion', () => {
    for (const name of ['correct', 'partial', 'wrong', 'streak', 'freeze', 'sticker']) {
      expect(getRecipe(name, true)).toEqual(getRecipe(name, false));
    }
  });

  it('shortens the fanfares with reduced motion', () => {
    for (const name of ['badge', 'challenge', 'goal']) {
      expect(getRecipe(name, true)).toHaveLength(1);
      expect(getRecipe(name, true)[0].dur).toBeLessThanOrEqual(0.25);
    }
    expect(getRecipe('badge', false)).toHaveLength(3);
    expect(getRecipe('levelUp', false)).toHaveLength(5);
    expect(getRecipe('levelUp', true)).toHaveLength(2);
    const total = (steps) => Math.max(...steps.map((s) => s.at + s.dur));
    expect(total(getRecipe('levelUp', true))).toBeLessThanOrEqual(0.2 + 1e-9);
    expect(total(getRecipe('levelUp', false))).toBeLessThanOrEqual(0.6 + 1e-9);
  });

  it('plays the challenge fanfare an octave below the badge', () => {
    const badge = getRecipe('badge', false).map((s) => s.from);
    const challenge = getRecipe('challenge', false).map((s) => s.from);
    expect(challenge).toEqual(badge.map((f) => f / 2));
  });

  it('plays the goal as a chord (simultaneous notes)', () => {
    const goal = getRecipe('goal', false);
    expect(goal.length).toBe(3);
    expect(new Set(goal.map((s) => s.at)).size).toBe(1);
  });

  it('marks which sounds are celebrations', () => {
    expect(CELEBRATION_SOUNDS).toEqual(['sticker', 'badge', 'challenge', 'goal', 'streak', 'freeze', 'levelUp']);
  });

  it('returns an empty recipe for an unknown name', () => {
    expect(getRecipe('nope', false)).toEqual([]);
  });
});
