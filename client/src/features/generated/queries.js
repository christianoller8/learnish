import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { qk } from '../../lib/query/keys.js';

/** Generated tasks with today's usage (`GET /api/generated`). `filters`: `{ type?, status? }`. */
export function useGeneratedList(filters = {}, options) {
  const api = useApi();
  return useQuery({
    queryKey: qk.generated.list(filters),
    queryFn: ({ signal }) => api.listGeneratedTasks(Object.keys(filters).length ? filters : undefined, { signal }),
    ...options,
  });
}

/**
 * Asks Claude for a new task (`POST /api/generated`, up to ~4.5 min). Playing, flagging and deleting never touch
 * Progreso, so only the generated list needs refreshing.
 */
export function useGenerateTask() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input) => api.generateTask(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.generated.all }),
  });
}

/** Flags or unflags a generated task (`PATCH /api/generated/:id`). */
export function useUpdateGenerated() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, note }) => api.updateGeneratedTask(id, note ? { status, note } : { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.generated.all }),
  });
}

/** Deletes a generated task; attempts and XP stay in the history (`DELETE /api/generated/:id`). */
export function useDeleteGenerated() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.deleteGeneratedTask(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.generated.all }),
  });
}
