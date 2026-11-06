/**
 * Motion tokens for JS animations (motion/react, WAAPI). They mirror the CSS variables in
 * design/tokens.css (DESIGN.md §6.2). Durations are in seconds for motion/react; use `ms` for WAAPI.
 */

/** Cubic-bezier control points. */
export const ease = {
  out: [0.23, 1, 0.32, 1],
  inOut: [0.77, 0, 0.175, 1],
  drawer: [0.32, 0.72, 0, 1],
  snap: [0.34, 1.32, 0.64, 1],
  fly: [0.45, 0, 0.2, 1],
};

/** Durations in seconds. */
export const dur = { press: 0.12, fast: 0.16, base: 0.22, slow: 0.32, flip: 0.4, snap: 0.55, fill: 0.7 };

/** Durations in milliseconds, for WAAPI and timers. */
export const ms = {
  press: 120,
  fast: 160,
  base: 220,
  slow: 320,
  flip: 400,
  snap: 550,
  fill: 700,
};

export const spring = {
  snappy: { type: 'spring', duration: 0.3, bounce: 0 },
  sticker: { type: 'spring', duration: 0.55, bounce: 0.28 },
  pop: { type: 'spring', duration: 0.45, bounce: 0.35 },
  gentle: { type: 'spring', duration: 0.5, bounce: 0.1 },
};

/** 40 ms per element, capped at 8 elements (320 ms). */
export const stagger = { step: 0.04, max: 8 };

/** CSS `cubic-bezier(...)` string for a control-point array. */
export function bezier(points) {
  return `cubic-bezier(${points.join(', ')})`;
}

/**
 * Delay in seconds for the nth element of a staggered list (capped).
 * @param {number} index
 * @param {boolean} [reduced]  with reduced motion there is no stagger
 */
export function staggerDelay(index, reduced = false) {
  if (reduced) return 0;
  return Math.min(index, stagger.max) * stagger.step;
}

/**
 * Counter animation duration: 400 ms + 8 ms per unit, max 900 ms (DESIGN.md §6.3).
 * @param {number} delta
 */
export function counterDuration(delta) {
  return Math.min(900, Math.max(400, 400 + Math.abs(delta) * 8));
}

/** ease-out quart: `1 - (1 - t)^4`, used by counters. */
export function easeOutQuart(t) {
  return 1 - Math.pow(1 - t, 4);
}
