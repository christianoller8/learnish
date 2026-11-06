import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useExamClock } from './useExamClock.js';

const advance = (ms) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe('useExamClock', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('counts down only while running and holds the value on pause', async () => {
    const { result, rerender } = renderHook(({ running }) => useExamClock({ initialMs: 60_000, running }), { initialProps: { running: false } });
    await advance(10_000);
    expect(result.current.seconds).toBe(60);
    rerender({ running: true });
    await advance(10_000);
    expect(result.current.seconds).toBe(50);
    rerender({ running: false });
    const held = result.current.remainingMs;
    await advance(20_000);
    expect(result.current.remainingMs).toBe(held);
  });

  it('sends a heartbeat every 5 seconds and when the page is hidden', async () => {
    const onHeartbeat = vi.fn();
    renderHook(() => useExamClock({ initialMs: 600_000, running: true, onHeartbeat }));
    await advance(10_100);
    expect(onHeartbeat).toHaveBeenCalledTimes(2);
    expect(onHeartbeat).toHaveBeenLastCalledWith({ keepalive: false });
    window.dispatchEvent(new Event('pagehide'));
    expect(onHeartbeat).toHaveBeenLastCalledWith({ keepalive: true });
  });

  it('warns at 10, 5 and 1 minute, once each', async () => {
    const onWarning = vi.fn();
    renderHook(() => useExamClock({ initialMs: 11 * 60_000, running: true, onWarning, tickMs: 1000 }));
    await advance(61_000);
    expect(onWarning).toHaveBeenCalledTimes(1);
    expect(onWarning.mock.calls[0][0]).toBe(10);
    await advance(5 * 60_000);
    expect(onWarning.mock.calls.map((c) => c[0])).toEqual([10, 5]);
    await advance(4 * 60_000);
    expect(onWarning.mock.calls.map((c) => c[0])).toEqual([10, 5, 1]);
  });

  it('expires once when it reaches zero', async () => {
    const onExpire = vi.fn();
    const { result } = renderHook(() => useExamClock({ initialMs: 3000, running: true, onExpire }));
    await advance(5000);
    expect(result.current.seconds).toBe(0);
    expect(onExpire).toHaveBeenCalledTimes(1);
    await advance(5000);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });
});
