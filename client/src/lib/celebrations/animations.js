import { bezier, ease } from '../motion.js';

/**
 * WAAPI choreography for the celebrations (DESIGN.md §6.3 and §6.7). Keyframe builders are pure
 * (and tested); the `play*` helpers drive real elements and always resolve, even without WAAPI.
 */

export const XP_FLIGHT_MS = 760;
export const STICKER_STICK_MS = 1300;

/** @typedef {{ x: number, y: number }} Point */

/**
 * "+N XP" flight keyframes: rises 14 px, describes an arc and enters the XP chip at scale .55.
 * @param {Point} from  centre of the origin, minus half the chip size
 * @param {Point} to  centre of the XP chip, minus half the chip size
 */
export function xpFlightKeyframes(from, to) {
  const mx = from.x + (to.x - from.x) * 0.35;
  const my = Math.min(from.y, to.y) - 70;
  return [
    { transform: `translate(${from.x}px, ${from.y + 8}px) scale(.85)`, opacity: 0 },
    { transform: `translate(${from.x}px, ${from.y - 14}px) scale(1.06)`, opacity: 1, offset: 0.16 },
    { transform: `translate(${mx}px, ${my}px) scale(.95)`, opacity: 1, offset: 0.55 },
    { transform: `translate(${to.x}px, ${to.y}px) scale(.55)`, opacity: 0.85 },
  ];
}

/** Reduced-motion version: the chip fades in place and out (900 ms), no travel. */
export function xpFadeKeyframes() {
  return [{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }];
}

/**
 * "Pegar el cromo": enters large at the stage centre (0 to 22 %, ease-out), holds (22 to 50 %, linear),
 * flies to its slot with a light bounce (50 to 88 %, ease-snap) and settles with a squash (88 to 100 %).
 * The curve lives on each keyframe, not on the whole animation (DESIGN.md §6.7).
 * @param {Point} stage  stage centre
 * @param {Point} slot  slot centre
 * @param {number} tilt  final rotation in degrees
 * @param {number} fromScale  the sticker is shown at 1.9x on the stage; `fromScale` is that factor
 */
export function stickerStickKeyframes(stage, slot, tilt = 0, fromScale = 1.9) {
  const at = (p, scale, rotate) => `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) rotate(${rotate}deg) scale(${scale})`;
  return [
    { transform: at(stage, 0.6, -8), opacity: 0, easing: bezier(ease.out), offset: 0 },
    { transform: at(stage, fromScale, -4), opacity: 1, easing: 'linear', offset: 0.22 },
    { transform: at(stage, fromScale, -4), opacity: 1, easing: bezier(ease.snap), offset: 0.5 },
    { transform: `${at(slot, 1, tilt)} scale(1.02, .97)`, opacity: 1, easing: bezier(ease.out), offset: 0.88 },
    { transform: at(slot, 1, tilt), opacity: 1, offset: 1 },
  ];
}

/** Reduced-motion version: the sticker simply appears over its slot and fades (200 ms in). */
export function stickerFadeKeyframes(slot, tilt = 0) {
  const base = `translate(${slot.x}px, ${slot.y}px) translate(-50%, -50%) rotate(${tilt}deg)`;
  return [
    { transform: base, opacity: 0 },
    { transform: base, opacity: 1, offset: 0.35 },
    { transform: base, opacity: 1 },
  ];
}

/** Streak flame: scale .85 to 1.18 to 1 with two flickers (rotation +-4 deg, scaleY 1.06). */
export function flamePopKeyframes() {
  return [
    { transform: 'scale(.85) rotate(0deg)', offset: 0 },
    { transform: 'scale(1.18) rotate(-4deg) scaleY(1.06)', offset: 0.3 },
    { transform: 'scale(1.05) rotate(4deg)', offset: 0.5 },
    { transform: 'scale(1.12) rotate(-3deg) scaleY(1.06)', offset: 0.7 },
    { transform: 'scale(1) rotate(0deg)', offset: 1 },
  ];
}

/** Centre of an element or point. */
export function centerOf(target) {
  if (!target) return null;
  if (typeof target === 'function') return centerOf(target());
  if ('x' in target && 'y' in target && !('getBoundingClientRect' in target)) return { x: target.x, y: target.y };
  const rect = target.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/**
 * Runs a WAAPI animation and resolves when it ends (or at once when WAAPI is unavailable).
 * @param {HTMLElement} el
 * @param {Keyframe[]} keyframes
 * @param {KeyframeAnimationOptions} options
 */
export function runAnimation(el, keyframes, options) {
  return new Promise((resolve) => {
    if (typeof el.animate !== 'function') {
      resolve();
      return;
    }
    const animation = el.animate(keyframes, options);
    animation.onfinish = () => resolve();
    animation.oncancel = () => resolve();
  });
}

/** Heartbeat on a target (the XP chip): scale 1.08 for 260 ms. */
export function pulse(el) {
  if (!el || typeof el.animate !== 'function') return;
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 260, easing: bezier(ease.out) });
}

/** Streak flame pop, 600 ms. */
export function popFlame(el) {
  if (!el || typeof el.animate !== 'function') return;
  el.animate(flamePopKeyframes(), { duration: 600, easing: bezier(ease.out) });
}
