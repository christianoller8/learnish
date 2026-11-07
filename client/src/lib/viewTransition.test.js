import { afterEach, describe, expect, it, vi } from 'vitest';
import { runWithViewTransition } from './viewTransition.js';

afterEach(() => {
  delete document.startViewTransition;
});

describe('runWithViewTransition', () => {
  it('runs the update at once when the API is missing', () => {
    const update = vi.fn();
    runWithViewTransition(update);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('runs the update at once with reduced motion, even with the API', () => {
    const start = vi.fn();
    document.startViewTransition = start;
    const update = vi.fn();
    runWithViewTransition(update, { reduced: true });
    expect(update).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();
  });

  it('runs the update at once when animation is not wanted (keyboard)', () => {
    const start = vi.fn();
    document.startViewTransition = start;
    const update = vi.fn();
    runWithViewTransition(update, { animate: false });
    expect(update).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();
  });

  it('wraps the update in a view transition otherwise', () => {
    const update = vi.fn();
    document.startViewTransition = vi.fn((callback) => {
      callback();
      return { finished: Promise.resolve() };
    });
    runWithViewTransition(update);
    expect(document.startViewTransition).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
  });
});
