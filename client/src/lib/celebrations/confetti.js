import canvasConfetti from 'canvas-confetti';

/**
 * Confetti "recortes del sobre" (DESIGN.md §6.5): foil strips (5 x 14), mini stickers (10 x 10, radius 2.5)
 * in the five component faces, and dots. Drawn with `canvas-confetti` + `shapeFromPath`.
 *
 * Rules enforced here: never with reduced motion, with the "Confeti" switch off or with the tab hidden;
 * at most one burst every 10 s; at most 3 L bursts per session (the next ones become M).
 * Over a modal `<dialog>` pass `canvas` (a canvas child of the dialog): the top layer hides page canvases.
 */

/** @typedef {'S'|'P'|'M'|'L'} ConfettiSize  S daily goal, P perfect task, M badge, L level-up / mock exam */

export const CONFETTI_SIZES = {
  S: { count: 30, velocity: [28, 34], spread: 70 },
  P: { count: 40, velocity: [28, 36], spread: 75 },
  M: { count: 44, velocity: [30, 38], spread: 90 },
  L: { count: 64, velocity: [34, 42], spread: 80 },
};
const RANK = ['S', 'P', 'M', 'L'];

const FOIL_COLORS = ['#E5AB12', '#B4B9C8', '#C4763F'];
const FACE_FALLBACK = ['#5b3fd1', '#0f9d8a', '#d96a00', '#1e90d8', '#c2255c'];
const FACE_VARS = ['--face-reading', '--face-uoe', '--face-writing', '--face-listening', '--face-speaking'];
const STRIP_PATH = 'M0 0h5v14H0z';
const STICKER_PATH = 'M2.5 0h5A2.5 2.5 0 0 1 10 2.5v5A2.5 2.5 0 0 1 7.5 10h-5A2.5 2.5 0 0 1 0 7.5v-5A2.5 2.5 0 0 1 2.5 0z';

/**
 * Piece count scaled for small screens (x 0.6 under 480 px) and weak CPUs (x 0.7 with <= 4 cores).
 * @param {number} base
 * @param {{ width: number, cores: number }} env
 */
export function scaledCount(base, { width, cores }) {
  return Math.round(base * (width < 480 ? 0.6 : 1) * (cores <= 4 ? 0.7 : 1));
}

/**
 * The biggest confetti size in a list (a batch of celebrations plays only its largest burst).
 * @param {string[]} sizes
 * @returns {ConfettiSize|null}
 */
export function pickBiggest(sizes) {
  let best = -1;
  for (const size of sizes) best = Math.max(best, RANK.indexOf(size));
  return best === -1 ? null : /** @type {ConfettiSize} */ (RANK[best]);
}

/**
 * Rate limiter: one burst per `minGapMs`, and at most `maxL` L bursts per session (then M).
 * @param {{ now?: () => number, minGapMs?: number, maxL?: number }} [options]
 */
export function createConfettiGovernor({ now = () => Date.now(), minGapMs = 10_000, maxL = 3 } = {}) {
  let last = -Infinity;
  let largeBursts = 0;
  return {
    /**
     * @param {ConfettiSize} size
     * @param {{ force?: boolean }} [options]  `force` skips the gap (follow-up bursts of one celebration)
     * @returns {ConfettiSize|null} the size to play, or null if rate limited
     */
    request(size, { force = false } = {}) {
      const t = now();
      if (!force && t - last < minGapMs) return null;
      let effective = size;
      if (size === 'L' && !force) {
        if (largeBursts >= maxL) effective = 'M';
        else largeBursts += 1;
      }
      if (!force) last = t;
      return effective;
    },
  };
}

function defaultEnv() {
  return { width: window.innerWidth, height: window.innerHeight, cores: navigator.hardwareConcurrency || 8 };
}

function faceColors() {
  if (typeof document === 'undefined') return FACE_FALLBACK;
  const style = getComputedStyle(document.documentElement);
  return FACE_VARS.map((name, i) => style.getPropertyValue(name).trim() || FACE_FALLBACK[i]);
}

const between = ([min, max]) => min + Math.random() * (max - min);

/**
 * @param {{ lib?: typeof canvasConfetti, governor?: ReturnType<typeof createConfettiGovernor>, getEnv?: () => { width: number, height: number, cores: number } }} [options]
 */
export function createConfettiPlayer({ lib = canvasConfetti, governor = createConfettiGovernor(), getEnv = defaultEnv } = {}) {
  /** @type {WeakMap<HTMLCanvasElement, Function>} */
  const instances = new WeakMap();
  let shapes = null;

  const getShapes = () => {
    shapes ??= { strip: lib.shapeFromPath({ path: STRIP_PATH }), sticker: lib.shapeFromPath({ path: STICKER_PATH }) };
    return shapes;
  };

  return {
    /**
     * Fires a burst. Returns whether anything was drawn.
     * @param {{ size: ConfettiSize, origin: { x: number, y: number }, enabled: boolean, reduced: boolean, hidden: boolean,
     *   canvas?: HTMLCanvasElement, angle?: number, spread?: number, force?: boolean, count?: number }} options
     *   `origin` in viewport pixels.
     */
    burst({ size, origin, enabled, reduced, hidden, canvas, angle = 90, spread, force = false, count }) {
      if (!enabled || reduced || hidden) return false;
      const effective = governor.request(size, { force });
      if (!effective) return false;

      const env = getEnv();
      const preset = CONFETTI_SIZES[effective];
      const total = scaledCount(count ?? preset.count, env);
      const strips = Math.round(total * 0.45);
      const stickers = Math.round(total * 0.33);
      const dots = Math.max(0, total - strips - stickers);

      let fire = lib;
      if (canvas) {
        fire = instances.get(canvas);
        if (!fire) {
          fire = lib.create(canvas, { resize: true, useWorker: true });
          instances.set(canvas, fire);
        }
      }

      const { strip, sticker } = getShapes();
      const faces = faceColors();
      const common = {
        origin: { x: origin.x / env.width, y: origin.y / env.height },
        angle,
        spread: spread ?? preset.spread,
        gravity: 0.9,
        decay: 0.92,
        ticks: 220,
        scalar: 1,
        disableForReducedMotion: true,
        zIndex: 80,
      };
      if (strips > 0) fire({ ...common, particleCount: strips, startVelocity: between(preset.velocity), colors: FOIL_COLORS, shapes: [strip] });
      if (stickers > 0) fire({ ...common, particleCount: stickers, startVelocity: between(preset.velocity), colors: faces, shapes: [sticker] });
      if (dots > 0) fire({ ...common, particleCount: dots, startVelocity: between(preset.velocity), colors: faces, shapes: ['circle'], scalar: 0.9 });
      return true;
    },
    /** Clears a dialog canvas and forgets its confetti instance (call when the dialog closes). */
    reset(canvas) {
      const instance = instances.get(canvas);
      if (instance && typeof instance.reset === 'function') instance.reset();
      instances.delete(canvas);
    },
  };
}

/** The shared player used by the CelebrationProvider. */
export const confettiPlayer = createConfettiPlayer();
