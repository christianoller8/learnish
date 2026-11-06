import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSkeletonGate } from './useSkeletonGate.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('useSkeletonGate', () => {
  it('does not show the skeleton for fast loads (< 300 ms)', () => {
    const { result, rerender } = renderHook(({ loading }) => useSkeletonGate(loading), { initialProps: { loading: true } });
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(200));
    rerender({ loading: false });
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current).toBe(false);
  });

  it('shows after 300 ms and stays at least 400 ms once shown', () => {
    const { result, rerender } = renderHook(({ loading }) => useSkeletonGate(loading), { initialProps: { loading: true } });
    act(() => vi.advanceTimersByTime(300));
    expect(result.current).toBe(true);
    act(() => vi.advanceTimersByTime(100));
    rerender({ loading: false });
    expect(result.current).toBe(true);
    act(() => vi.advanceTimersByTime(299));
    expect(result.current).toBe(true);
    act(() => vi.advanceTimersByTime(2));
    expect(result.current).toBe(false);
  });

  it('hides immediately when the skeleton was already visible long enough', () => {
    const { result, rerender } = renderHook(({ loading }) => useSkeletonGate(loading), { initialProps: { loading: true } });
    act(() => vi.advanceTimersByTime(900));
    expect(result.current).toBe(true);
    rerender({ loading: false });
    expect(result.current).toBe(false);
  });
});
