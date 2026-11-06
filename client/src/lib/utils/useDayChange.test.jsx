import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { qk } from '../query/keys.js';
import { useDayChange } from './useDayChange.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup() {
  const queryClient = new QueryClient();
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  renderHook(() => useDayChange(), { wrapper });
  return { invalidate };
}

const keysOf = (spy) => spy.mock.calls.map((c) => c[0].queryKey);

describe('useDayChange', () => {
  it('invalidates the day-bound queries at local midnight', () => {
    vi.setSystemTime(new Date(2026, 10, 5, 23, 59, 30));
    const { invalidate } = setup();
    expect(invalidate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(31_000);
    expect(keysOf(invalidate)).toEqual(expect.arrayContaining([qk.plan.today, qk.gamification, qk.progress.all, qk.review.summary]));
  });

  it('invalidates when the tab becomes visible on a different day', () => {
    vi.setSystemTime(new Date(2026, 10, 5, 22, 0, 0));
    const { invalidate } = setup();
    vi.setSystemTime(new Date(2026, 10, 6, 8, 0, 0));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(invalidate).toHaveBeenCalled();
  });

  it('does nothing when the tab becomes visible on the same day', () => {
    vi.setSystemTime(new Date(2026, 10, 5, 10, 0, 0));
    const { invalidate } = setup();
    vi.setSystemTime(new Date(2026, 10, 5, 12, 0, 0));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('schedules the next midnight again after firing', () => {
    vi.setSystemTime(new Date(2026, 10, 5, 23, 59, 59));
    const { invalidate } = setup();
    vi.advanceTimersByTime(2_100);
    const first = invalidate.mock.calls.length;
    expect(first).toBeGreaterThan(0);
    vi.advanceTimersByTime(24 * 3600 * 1000);
    expect(invalidate.mock.calls.length).toBeGreaterThan(first);
  });
});
