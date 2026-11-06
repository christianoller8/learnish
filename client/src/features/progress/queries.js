import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { useProfile } from '../../lib/query/hooks.js';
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

/** Weekly first-attempt accuracy of the five components (`GET /api/progress/components`). */
export function useComponentSeries(days, options) {
  const api = useApi();
  return useQuery({
    queryKey: qk.progress.components(days),
    queryFn: ({ signal }) => api.getComponentSeries(days ? { days } : undefined, { signal }),
    ...options,
  });
}

/** First-attempt answers of the objective components, oldest first (`GET /api/progress/answers`). */
export function useAnswerStrip({ component, days, limit } = {}, options) {
  const api = useApi();
  return useQuery({
    queryKey: qk.progress.answers(component, days, limit),
    queryFn: ({ signal }) => api.getAnswerStrip({ ...(component ? { component } : {}), ...(days ? { days } : {}), ...(limit ? { limit } : {}) }, { signal }),
    ...options,
  });
}

/**
 * "Do you reach B2?" (`GET /api/progress/readiness`). The chosen target is part of the key so changing it in
 * Settings refetches without a reload; `qk.progress.all` still invalidates it by prefix.
 */
export function useReadiness(options) {
  const api = useApi();
  const profile = useProfile();
  return useQuery({
    queryKey: [...qk.progress.readiness, profile.data?.targetScale ?? null],
    queryFn: ({ signal }) => api.getReadiness({ signal }),
    // Wait for the profile so the key holds the real target and the first answer is not fetched twice.
    enabled: !profile.isPending,
    ...options,
  });
}

/** Summary of one finished week (`GET /api/progress/weekly`); `week` undefined = the last finished one. */
export function useWeeklySummary(week, options) {
  const api = useApi();
  return useQuery({
    queryKey: qk.progress.weekly(week),
    queryFn: ({ signal }) => api.getWeeklySummary(week ? { week } : undefined, { signal }),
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
