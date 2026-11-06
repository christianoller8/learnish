import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { celebrationBus } from '../celebrations/bus.js';
import { qk } from './keys.js';
import { createQueryClient, shouldRetry } from './queryClient.js';
import { useRewardingMutation } from './useRewardingMutation.js';
import { ApiError } from '../api/errors.js';

function setup() {
  const queryClient = createQueryClient();
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  return { queryClient, invalidate, wrapper };
}

describe('useRewardingMutation', () => {
  it('celebrates data.rewards and invalidates everything derived from XP', async () => {
    const { invalidate, wrapper } = setup();
    const celebrate = vi.spyOn(celebrationBus, 'celebrate').mockImplementation(() => {});
    const rewards = { xpGained: 10 };
    const { result } = renderHook(() => useRewardingMutation(async () => ({ ok: true, rewards })), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({});
    });
    expect(celebrate).toHaveBeenCalledWith(rewards, expect.any(Object));
    const keys = invalidate.mock.calls.map((c) => c[0].queryKey);
    expect(keys).toEqual(expect.arrayContaining([qk.gamification, qk.album, qk.progress.all, qk.plan.today, qk.review.summary]));
    celebrate.mockRestore();
  });

  it('does nothing special when the response has no rewards, but still invalidates', async () => {
    const { invalidate, wrapper } = setup();
    const celebrate = vi.spyOn(celebrationBus, 'celebrate').mockImplementation(() => {});
    const { result } = renderHook(() => useRewardingMutation(async () => ({ ok: true })), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({});
    });
    expect(celebrate).toHaveBeenCalledWith(undefined, expect.any(Object));
    expect(invalidate).toHaveBeenCalled();
    celebrate.mockRestore();
  });

  it('passes perfect and origin options and still calls the caller onSuccess', async () => {
    const { wrapper } = setup();
    const celebrate = vi.spyOn(celebrationBus, 'celebrate').mockImplementation(() => {});
    const onSuccess = vi.fn();
    const origin = { x: 1, y: 2 };
    const { result } = renderHook(
      () => useRewardingMutation(async () => ({ rewards: { xpGained: 1 } }), { perfect: (data) => data.rewards.xpGained === 1, origin, onSuccess, extraInvalidate: [qk.task('t1')] }),
      { wrapper },
    );
    await act(async () => {
      await result.current.mutateAsync({});
    });
    expect(celebrate).toHaveBeenCalledWith({ xpGained: 1 }, { perfect: true, origin });
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    celebrate.mockRestore();
  });

  it('does not celebrate or invalidate when the mutation fails', async () => {
    const { invalidate, wrapper } = setup();
    const celebrate = vi.spyOn(celebrationBus, 'celebrate').mockImplementation(() => {});
    const { result } = renderHook(
      () =>
        useRewardingMutation(async () => {
          throw new ApiError(409, 'ALREADY_ANSWERED', 'x');
        }),
      { wrapper },
    );
    await act(async () => {
      await result.current.mutateAsync({}).catch(() => {});
    });
    expect(celebrate).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
    celebrate.mockRestore();
  });
});

describe('query client defaults', () => {
  it('uses the documented defaults', () => {
    const client = createQueryClient();
    const defaults = client.getDefaultOptions();
    expect(defaults.queries.staleTime).toBe(30_000);
    expect(defaults.queries.refetchOnWindowFocus).toBe(true);
    expect(defaults.mutations.retry).toBe(0);
  });
  it('retries once, but not client errors or network failures', () => {
    expect(shouldRetry(0, new ApiError(500, 'INTERNAL', 'x'))).toBe(true);
    expect(shouldRetry(1, new ApiError(500, 'INTERNAL', 'x'))).toBe(false);
    expect(shouldRetry(0, new ApiError(404, 'NOT_FOUND', 'x'))).toBe(false);
    expect(shouldRetry(0, new ApiError(0, 'NETWORK', 'x'))).toBe(false);
    expect(shouldRetry(0, new Error('boom'))).toBe(true);
  });
  it('reports network errors from queries and mutations to the detector', async () => {
    const onNetworkError = vi.fn();
    const client = createQueryClient({ onNetworkError });
    await client.fetchQuery({ queryKey: ['x'], queryFn: async () => { throw new ApiError(0, 'NETWORK', 'down'); }, retry: false }).catch(() => {});
    expect(onNetworkError).toHaveBeenCalledTimes(1);
    await client.fetchQuery({ queryKey: ['y'], queryFn: async () => { throw new ApiError(500, 'INTERNAL', 'x'); }, retry: false }).catch(() => {});
    expect(onNetworkError).toHaveBeenCalledTimes(1);
  });
});

describe('query keys', () => {
  it('are stable and include the family prefix', () => {
    expect(qk.progress.summary(30).slice(0, 1)).toEqual(qk.progress.all);
    expect(qk.progress.summary(30)).toEqual(['progress', 'summary', 30]);
    expect(qk.task('rue-p2-001')).toEqual(['tasks', 'detail', 'rue-p2-001']);
    expect(qk.plan.today).toEqual(['plan', 'today']);
    expect(qk.review.summary[0]).toBe(qk.review.all[0]);
  });
});
