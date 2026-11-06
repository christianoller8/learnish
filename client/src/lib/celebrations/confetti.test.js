import { describe, expect, it, vi } from 'vitest';
import { CONFETTI_SIZES, createConfettiGovernor, createConfettiPlayer, pickBiggest, scaledCount } from './confetti.js';

function fakeLib() {
  const fire = vi.fn();
  const lib = Object.assign(vi.fn(), {
    shapeFromPath: vi.fn(({ path }) => ({ path })),
    create: vi.fn(() => fire),
  });
  return { lib, fire };
}
const env = { width: 1280, height: 800, cores: 8 };

describe('scaledCount', () => {
  it('multiplies by 0.6 under 480 px and by 0.7 with 4 cores or fewer', () => {
    expect(scaledCount(100, { width: 1200, cores: 8 })).toBe(100);
    expect(scaledCount(100, { width: 390, cores: 8 })).toBe(60);
    expect(scaledCount(100, { width: 1200, cores: 4 })).toBe(70);
    expect(scaledCount(100, { width: 390, cores: 2 })).toBe(42);
  });
});

describe('pickBiggest', () => {
  it('orders L > M > P > S and ignores unknown sizes', () => {
    expect(pickBiggest(['S', 'M', 'P'])).toBe('M');
    expect(pickBiggest(['S', 'L', 'M'])).toBe('L');
    expect(pickBiggest(['S'])).toBe('S');
    expect(pickBiggest([])).toBeNull();
    expect(pickBiggest(['x'])).toBeNull();
  });
});

describe('createConfettiGovernor', () => {
  it('allows one burst every 10 seconds', () => {
    let now = 1_000;
    const governor = createConfettiGovernor({ now: () => now });
    expect(governor.request('M')).toBe('M');
    now += 9_999;
    expect(governor.request('S')).toBeNull();
    now += 2;
    expect(governor.request('S')).toBe('S');
  });

  it('downgrades L to M after three L bursts in the session', () => {
    let now = 0;
    const governor = createConfettiGovernor({ now: () => now });
    const results = [];
    for (let i = 0; i < 5; i += 1) {
      now += 11_000;
      results.push(governor.request('L'));
    }
    expect(results).toEqual(['L', 'L', 'L', 'M', 'M']);
  });

  it('a forced follow-up burst of the same celebration skips the gap', () => {
    const governor = createConfettiGovernor({ now: () => 0 });
    expect(governor.request('L')).toBe('L');
    expect(governor.request('L', { force: true })).toBe('L');
  });
});

describe('createConfettiPlayer', () => {
  const make = (overrides = {}) => {
    const { lib, fire } = fakeLib();
    const player = createConfettiPlayer({ lib, governor: createConfettiGovernor({ now: () => 0 }), getEnv: () => env, ...overrides });
    return { player, lib, fire };
  };

  it('does nothing when confetti is off, motion is reduced or the tab is hidden', () => {
    for (const flag of [{ enabled: false }, { reduced: true }, { hidden: true }]) {
      const { player, lib } = make();
      expect(player.burst({ size: 'M', origin: { x: 100, y: 100 }, ...flag })).toBe(false);
      expect(lib).not.toHaveBeenCalled();
    }
  });

  it('fires strips, mini stickers and dots that add up to the size count', () => {
    const { player, lib } = make();
    expect(player.burst({ size: 'M', origin: { x: 640, y: 400 }, enabled: true, reduced: false, hidden: false })).toBe(true);
    expect(lib).toHaveBeenCalledTimes(3);
    const total = lib.mock.calls.reduce((sum, [options]) => sum + options.particleCount, 0);
    expect(total).toBe(CONFETTI_SIZES.M.count);
    const first = lib.mock.calls[0][0];
    expect(first.origin).toEqual({ x: 0.5, y: 0.5 });
    expect(first).toMatchObject({ gravity: 0.9, decay: 0.92, ticks: 220, disableForReducedMotion: true });
    expect(lib.mock.calls.some(([o]) => o.shapes.includes('circle'))).toBe(true);
    expect(lib.shapeFromPath).toHaveBeenCalled();
  });

  it('draws on a canvas inside a dialog when one is given', () => {
    const { player, lib, fire } = make();
    const canvas = document.createElement('canvas');
    player.burst({ size: 'L', origin: { x: 100, y: 100 }, canvas, enabled: true, reduced: false, hidden: false });
    expect(lib.create).toHaveBeenCalledWith(canvas, { resize: true, useWorker: true });
    expect(fire).toHaveBeenCalledTimes(3);
    expect(lib).not.toHaveBeenCalled();
  });

  it('reuses the dialog confetti instance for the same canvas and can reset it', () => {
    const { player, lib } = make();
    const canvas = document.createElement('canvas');
    const args = { size: 'S', canvas, origin: { x: 1, y: 1 }, enabled: true, reduced: false, hidden: false, force: true };
    player.burst(args);
    player.burst(args);
    expect(lib.create).toHaveBeenCalledTimes(1);
    player.reset(canvas);
    player.burst(args);
    expect(lib.create).toHaveBeenCalledTimes(2);
  });

  it('is rate limited by the governor', () => {
    const { player, lib } = make();
    const args = { size: 'S', origin: { x: 1, y: 1 }, enabled: true, reduced: false, hidden: false };
    expect(player.burst(args)).toBe(true);
    lib.mockClear();
    expect(player.burst(args)).toBe(false);
    expect(lib).not.toHaveBeenCalled();
  });
});
