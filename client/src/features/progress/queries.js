import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { qk } from '../../lib/query/keys.js';

/** Component and type accuracy over a window (`GET /api/progress/summary`). `days` undefined = whole history. */
export function useProgressSummary(days, options) {
  const api = useApi();
  return useQuery({
    queryKey: qk.progress.summary(days),
    queryFn: ({ signal }) => api.getProgressSummary(days ? { days } : undefined, { signal }),
    ...options,
  });
}

/** One entry per day, zero-filled (`GET /api/progress/history`). */
export function useProgressHistory(days, options) {
  const api = useApi();
  return useQuery({
    queryKey: qk.progress.history(days),
    queryFn: ({ signal }) => api.getProgressHistory({ days }, { signal }),
    ...options,
  });
}
