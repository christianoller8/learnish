import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { qk } from '../../lib/query/keys.js';

/** Practice catalogue by paper and part (`GET /api/catalog`). */
export function useCatalog() {
  const api = useApi();
  return useQuery({ queryKey: qk.catalog, queryFn: ({ signal }) => api.getCatalog({ signal }) });
}

/** Practice tasks, optionally filtered by `type` / `paper` (`GET /api/tasks`). */
export function useTaskList(filters = {}, options = {}) {
  const api = useApi();
  return useQuery({ queryKey: qk.tasks.list(filters), queryFn: ({ signal }) => api.listTasks(filters, { signal }), ...options });
}

/** Album pages: one per task type, with a numbered slot per task (`GET /api/album`). */
export function useAlbum() {
  const api = useApi();
  return useQuery({ queryKey: qk.album, queryFn: ({ signal }) => api.getAlbum({ signal }) });
}

/** One public task (`GET /api/tasks/:id`): `{ task, progress }`. */
export function useTask(taskId, options = {}) {
  const api = useApi();
  return useQuery({ queryKey: qk.task(taskId), queryFn: ({ signal }) => api.getTask(taskId, { signal }), enabled: Boolean(taskId), ...options });
}
