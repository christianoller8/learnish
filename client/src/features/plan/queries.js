import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { qk } from '../../lib/query/keys.js';

/** Today's plan (`GET /api/plan/today`). */
export function useTodayPlan(options) {
  const api = useApi();
  return useQuery({ queryKey: qk.plan.today, queryFn: ({ signal }) => api.getTodayPlan({ signal }), ...options });
}

/** Rebuilds the plan keeping what is already done; the response replaces the cached plan. */
export function useRegeneratePlan() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.regenerateTodayPlan(),
    onSuccess: (plan) => {
      queryClient.setQueryData(qk.plan.today, plan);
    },
  });
}

/** Review summary (`GET /api/review/summary`): errors due, vocabulary due and new. */
export function useReviewSummary(options) {
  const api = useApi();
  return useQuery({ queryKey: qk.review.summary, queryFn: ({ signal }) => api.getReviewSummary({ signal }), ...options });
}
