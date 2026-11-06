import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCountdown } from './useCountdown.js';

describe('useCountdown', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('holds its value until it runs, then counts down and calls onDone once', async () => {
    const onDone = vi.fn();
    const { result, rerender } = renderHook(({ running }) => useCountdown({ ms: 3000, running, onDone }), { initialProps: { running: false } });
    expect(result.current.seconds).toBe(3);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(result.current.seconds).toBe(3);

    rerender({ running: true });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(result.current.seconds).toBe(2);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(result.current.seconds).toBe(0);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('pauses without losing the time left', async () => {
    const { result, rerender } = renderHook(({ running }) => useCountdown({ ms: 10_000, running }), { initialProps: { running: true } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    rerender({ running: false });
    const held = result.current.remainingMs;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(result.current.remainingMs).toBe(held);
    rerender({ running: true });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(result.current.remainingMs).toBeLessThan(held);
    expect(result.current.remainingMs).toBeGreaterThan(held - 1500);
  });
});
