import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError, isNetworkError } from '../api/errors.js';

/**
 * Retry once, except for client errors (4xx) and network failures, which will not fix themselves
 * in a second (the server-down screen handles reconnection).
 */
export function shouldRetry(failureCount, error) {
  if (failureCount >= 1) return false;
  if (error instanceof ApiError && (error.status === 0 || (error.status >= 400 && error.status < 500))) return false;
  return true;
}

/**
 * Query client with the app defaults: staleTime 30 s, one retry for queries and none for mutations,
 * refetch on window focus. Network errors from any query or mutation call `onNetworkError`
 * (the server-down detector).
 * @param {{ onNetworkError?: (error: ApiError) => void }} [options]
 */
export function createQueryClient({ onNetworkError } = {}) {
  const notify = (error) => {
    if (isNetworkError(error)) onNetworkError?.(error);
  };
  return new QueryClient({
    queryCache: new QueryCache({ onError: notify }),
    mutationCache: new MutationCache({ onError: notify }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: shouldRetry,
        refetchOnWindowFocus: true,
      },
      mutations: { retry: 0 },
    },
  });
}
