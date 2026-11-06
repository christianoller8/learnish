import { describe, expect, it, vi } from 'vitest';
import { centerOf, flamePopKeyframes, popFlame, pulse, runAnimation, stickerFadeKeyframes, stickerStickKeyframes, xpFadeKeyframes, xpFlightKeyframes } from './animations.js';

describe('xpFlightKeyframes', () => {
  it('rises, arcs above both points and lands at the chip scaled to .55', () => {
    const frames = xpFlightKeyframes({ x: 100, y: 400 }, { x: 900, y: 30 });
    expect(frames).toHaveLength(4);
    expect(frames[1].transform).toContain('translate(100px, 386px)');
    expect(frames[2].transform).toContain('translate(380px, -40px)');
    expect(frames[3].transform).toContain('translate(900px, 30px) scale(.55)');
    expect(frames.map((f) => f.offset)).toEqual([undefined, 0.16, 0.55, undefined]);
  });
  it('reduced version only changes opacity', () => {
    for (const frame of xpFadeKeyframes()) expect(Object.keys(frame).filter((k) => k !== 'offset')).toEqual(['opacity']);
  });
});

describe('stickerStickKeyframes', () => {
  const frames = stickerStickKeyframes({ x: 500, y: 300 }, { x: 200, y: 600 }, 2);
  it('has the 22 / 50 / 88 percent beats with per-keyframe easing', () => {
    expect(frames.map((f) => f.offset)).toEqual([0, 0.22, 0.5, 0.88, 1]);
    expect(frames[0].easing).toContain('cubic-bezier(0.23');
    expect(frames[1].easing).toBe('linear');
    expect(frames[2].easing).toContain('cubic-bezier(0.34');
  });
  it('holds at 1.9x on the stage and settles at 1x on the slot', () => {
    expect(frames[1].transform).toContain('translate(500px, 300px)');
    expect(frames[1].transform).toContain('scale(1.9)');
    expect(frames[2].transform).toBe(frames[1].transform);
    expect(frames[4].transform).toContain('translate(200px, 600px)');
    expect(frames[4].transform).toContain('rotate(2deg) scale(1)');
    expect(frames[3].transform).toContain('scale(1.02, .97)');
  });
  it('reduced version fades in place over the slot', () => {
    const faded = stickerFadeKeyframes({ x: 200, y: 600 }, 2);
    expect(new Set(faded.map((f) => f.transform)).size).toBe(1);
    expect(faded[0].opacity).toBe(0);
  });
});

describe('flame and helpers', () => {
  it('flame pop goes 0.85 -> 1.18 -> 1', () => {
    const frames = flamePopKeyframes();
    expect(frames[0].transform).toContain('scale(.85)');
    expect(frames[1].transform).toContain('scale(1.18)');
    expect(frames.at(-1).transform).toContain('scale(1)');
  });
  it('centerOf handles points, elements, functions and null', () => {
    expect(centerOf({ x: 4, y: 5 })).toEqual({ x: 4, y: 5 });
    expect(centerOf(null)).toBeNull();
    const el = document.createElement('div');
    el.getBoundingClientRect = () => ({ left: 10, top: 20, width: 100, height: 40 });
    expect(centerOf(el)).toEqual({ x: 60, y: 40 });
    expect(centerOf(() => ({ x: 1, y: 2 }))).toEqual({ x: 1, y: 2 });
  });
  it('runAnimation resolves immediately without WAAPI and when the animation finishes', async () => {
    await expect(runAnimation({}, [], {})).resolves.toBeUndefined();
    const animation = {};
    const el = { animate: vi.fn(() => animation) };
    const promise = runAnimation(el, [], { duration: 10 });
    animation.onfinish();
    await expect(promise).resolves.toBeUndefined();
  });
  it('pulse and popFlame are safe on missing elements', () => {
    expect(() => pulse(null)).not.toThrow();
    expect(() => popFlame(document.createElement('i'))).not.toThrow();
    const el = { animate: vi.fn() };
    pulse(el);
    popFlame(el);
    expect(el.animate).toHaveBeenCalledTimes(2);
  });
});
