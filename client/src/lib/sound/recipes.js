/**
 * Sound recipes (MEJORAS R14). Pure data: no audio code here, so the engine and the tests can reason about
 * them. Times are in seconds from the start of the sound; frequencies in Hz.
 *
 * @typedef {{ kind: 'tone', wave: 'sine'|'triangle'|'square'|'sawtooth', from: number, to?: number, at: number, dur: number, gain?: number }
 *   | { kind: 'noise', at: number, dur: number, filter: number, gain?: number }} SoundStep
 */

/** Gain of the master bus; every recipe sits below it. */
export const MASTER_GAIN = 0.12;

export const SOUND_NAMES = ['correct', 'partial', 'wrong', 'sticker', 'badge', 'challenge', 'goal', 'streak', 'freeze', 'levelUp'];

/** Sounds that celebrate a reward (they are rate-limited together; answer sounds are not). */
export const CELEBRATION_SOUNDS = ['sticker', 'badge', 'challenge', 'goal', 'streak', 'freeze', 'levelUp'];

const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const C6 = 1046.5;
const E6 = 1318.51;

/** @returns {SoundStep} */
const tone = (wave, from, at, dur, extra = {}) => ({ kind: 'tone', wave, from, at, dur, ...extra });

/** Notes played one after another. */
const sequence = (wave, freqs, dur) => freqs.map((f, i) => tone(wave, f, i * dur, dur));

/** @type {Record<string, { normal: SoundStep[], reduced?: SoundStep[] }>} */
const RECIPES = {
  correct: { normal: [tone('sine', 660, 0, 0.07), tone('sine', 880, 0.07, 0.07)] },
  partial: { normal: [tone('sine', 520, 0, 0.09)] },
  wrong: { normal: [tone('triangle', 220, 0, 0.18, { to: 180 })] },
  sticker: { normal: [{ kind: 'noise', at: 0, dur: 0.04, filter: 2400 }, tone('sine', 600, 0.04, 0.06)] },
  badge: { normal: sequence('sine', [C5, E5, G5], 0.09), reduced: [tone('sine', G5, 0, 0.12)] },
  challenge: { normal: sequence('sine', [C5 / 2, E5 / 2, G5 / 2], 0.09), reduced: [tone('sine', G5 / 2, 0, 0.12)] },
  goal: { normal: [C5, E5, G5].map((f) => tone('sine', f, 0, 0.25)), reduced: [tone('sine', G5, 0, 0.15)] },
  streak: { normal: sequence('sine', [C5, G5], 0.08) },
  freeze: { normal: [tone('sine', 1200, 0, 0.15)] },
  levelUp: { normal: sequence('sine', [C5, E5, G5, C6, E6], 0.12), reduced: sequence('sine', [G5, C6], 0.1) },
};

/**
 * Steps of a sound. With `reduced` (reduced motion) the fanfares are shortened; the answer sounds stay the
 * same because they carry information.
 * @param {string} name
 * @param {boolean} [reduced]
 * @returns {SoundStep[]}
 */
export function getRecipe(name, reduced = false) {
  const recipe = RECIPES[name];
  if (!recipe) return [];
  return reduced && recipe.reduced ? recipe.reduced : recipe.normal;
}
