import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { qk } from '../../lib/query/keys.js';

/** Writing practice tasks with status (`GET /api/writing/tasks`). */
export function useWritingTasks() {
  const api = useApi();
  return useQuery({ queryKey: qk.writing.tasks, queryFn: ({ signal }) => api.listWritingTasks({ signal }) });
}

/** Submissions of one task, without text (`GET /api/writing/submissions?taskId=`): the source of the history. */
export function useTaskSubmissions(taskId) {
  const api = useApi();
  return useQuery({
    queryKey: qk.writing.submissions(taskId),
    queryFn: ({ signal }) => api.listWritingSubmissions({ taskId }, { signal }),
    enabled: Boolean(taskId),
  });
}

/** Every submission, without text: used to count deliveries per task. */
export function useAllSubmissions() {
  const api = useApi();
  return useQuery({ queryKey: qk.writing.submissions(null), queryFn: ({ signal }) => api.listWritingSubmissions(undefined, { signal }) });
}

/** One submission with its text (`GET /api/writing/submissions/:id`). */
export function useSubmission(id, options = {}) {
  const api = useApi();
  return useQuery({
    queryKey: qk.writing.submission(id),
    queryFn: ({ signal }) => api.getWritingSubmission(id, { signal }),
    enabled: id != null,
    ...options,
  });
}

/** The model answer, available after the first submission (`GET /api/writing/tasks/:taskId/model-answer`). */
export function useModelAnswer(taskId, enabled) {
  const api = useApi();
  return useQuery({ queryKey: qk.writing.modelAnswer(taskId), queryFn: ({ signal }) => api.getModelAnswer(taskId, { signal }), enabled: Boolean(taskId) && enabled });
}

/**
 * The open draft of a task, if any (list, then the one with its text). Never creates one: a draft is created
 * with the first keystroke so that opening a task and leaving leaves nothing behind.
 */
export function useOpenDraft(taskId) {
  const api = useApi();
  return useQuery({
    queryKey: [...qk.writing.submissions(taskId), 'open-draft'],
    queryFn: async ({ signal }) => {
      const list = await api.listWritingSubmissions({ taskId }, { signal });
      const draft = [...list.items].reverse().find((s) => s.status === 'draft' && s.examSessionId == null);
      if (!draft) return null;
      return (await api.getWritingSubmission(draft.id, { signal })).submission;
    },
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}
