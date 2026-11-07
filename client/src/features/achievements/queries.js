import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { qk } from '../../lib/query/keys.js';

/** The derived sticker album (`GET /api/album`, ARCHITECTURE §6.14). */
export function useAlbum(options) {
  const api = useApi();
  return useQuery({ queryKey: qk.album, queryFn: ({ signal }) => api.getAlbum({ signal }), ...options });
}

/** Latest XP ledger movements (`GET /api/xp/events`). */
export function useXpEvents(limit = 15, options) {
  const api = useApi();
  return useQuery({ queryKey: qk.xpEvents(limit), queryFn: ({ signal }) => api.listXpEvents({ limit }, { signal }), ...options });
}

/** The three challenges of this week with their progress (`GET /api/challenges/week`). */
export function useWeekChallenges(options) {
  const api = useApi();
  return useQuery({ queryKey: qk.challenges.week, queryFn: ({ signal }) => api.getWeekChallenges({ signal }), ...options });
}

/** Challenges completed per week, newest first (`GET /api/challenges/history`). */
export function useChallengeHistory(weeks, options) {
  const api = useApi();
  return useQuery({
    queryKey: qk.challenges.history(weeks),
    queryFn: ({ signal }) => api.getChallengeHistory(weeks ? { weeks } : undefined, { signal }),
    ...options,
  });
}
