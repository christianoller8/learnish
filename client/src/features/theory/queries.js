import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { qk } from '../../lib/query/keys.js';

/** Theory index with read state and mini-test progress (`GET /api/theory`). */
export function useTheoryList(options) {
  const api = useApi();
  return useQuery({ queryKey: qk.theory.list, queryFn: ({ signal }) => api.listTheory({ signal }), ...options });
}

/** One topic sheet (`GET /api/theory/:id`). */
export function useTheoryTopic(id, options) {
  const api = useApi();
  return useQuery({ queryKey: qk.theory.detail(id), queryFn: ({ signal }) => api.getTheory(id, { signal }), ...options });
}
