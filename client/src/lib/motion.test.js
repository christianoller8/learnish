import { describe, expect, it } from 'vitest';
import { bezier, counterDuration, ease, easeOutQuart, ms, dur, staggerDelay } from './motion.js';

describe('motion tokens', () => {
  it('ms and dur agree', () => {
    for (const key of Object.keys(dur)) expect(ms[key]).toBe(Math.round(dur[key] * 1000));
  });
  it('bezier builds a CSS string', () => {
    expect(bezier(ease.out)).toBe('cubic-bezier(0.23, 1, 0.32, 1)');
  });
});

describe('staggerDelay', () => {
  it('is 40 ms per element up to 8 elements', () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(3)).toBeCloseTo(0.12);
    expect(staggerDelay(20)).toBeCloseTo(0.32);
  });
  it('is zero with reduced motion', () => {
    expect(staggerDelay(5, true)).toBe(0);
  });
});

describe('counterDuration', () => {
  it('is 400 ms + 8 ms per unit, clamped to 900', () => {
    expect(counterDuration(0)).toBe(400);
    expect(counterDuration(25)).toBe(600);
    expect(counterDuration(-25)).toBe(600);
    expect(counterDuration(5000)).toBe(900);
  });
});

describe('easeOutQuart', () => {
  it('maps 0 to 0 and 1 to 1 and is front-loaded', () => {
    expect(easeOutQuart(0)).toBe(0);
    expect(easeOutQuart(1)).toBe(1);
    expect(easeOutQuart(0.5)).toBeGreaterThan(0.9);
  });
});
