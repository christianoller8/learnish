import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { qk } from '../../lib/query/keys.js';

/** Mock exams with their in-progress session and best score (`GET /api/exams`). */
export function useExams() {
  const api = useApi();
  return useQuery({ queryKey: qk.exams.list, queryFn: ({ signal }) => api.listExams({ signal }) });
}

/** Composition of one exam (`GET /api/exams/:id`). */
export function useExam(examId) {
  const api = useApi();
  return useQuery({ queryKey: qk.exams.detail(examId), queryFn: ({ signal }) => api.getExam(examId, { signal }), enabled: Boolean(examId) });
}

/**
 * A session. The server settles the timers when it reads it, so it is read fresh on load and then never
 * refetched behind the runner's back: no refetch on reconnect, focus or remount, and nothing is kept in the
 * cache after the screen closes. With `loadOnce` the query disables itself once it has data, so invalidations skip it too.
 */
export function useExamSession(sessionId, { loadOnce = false, ...options } = {}) {
  const api = useApi();
  return useQuery({
    queryKey: qk.examSessions.detail(sessionId),
    queryFn: ({ signal }) => api.getExamSession(sessionId, { signal }),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    ...options,
    enabled: loadOnce ? (query) => Number.isInteger(sessionId) && query.state.data === undefined : Number.isInteger(sessionId),
  });
}

/** Completed or finished sessions (`GET /api/exam-sessions`). */
export function useExamSessions(filters = {}) {
  const api = useApi();
  return useQuery({ queryKey: qk.examSessions.list(filters), queryFn: ({ signal }) => api.listExamSessions(filters, { signal }) });
}

/**
 * Combines the task queries. Defined once so `useQueries` can share structure: while the tasks do not change,
 * `data` keeps the same array (and task) identities, which keeps the Listening audio plan and its effect stable.
 */
function combineTasks(results) {
  const done = results.length > 0 && results.every((r) => r.data);
  return {
    data: done ? results.map((r) => r.data.task) : null,
    isPending: results.some((r) => r.isPending),
    error: results.find((r) => r.error)?.error ?? null,
  };
}

/**
 * Public tasks by id, in order. `data` is the array of tasks once all are loaded, else null.
 * @param {string[]} taskIds
 */
export function useExamTasks(taskIds) {
  const api = useApi();
  const queryClient = useQueryClient();
  const combined = useQueries({
    queries: taskIds.map((id) => ({ queryKey: qk.task(id), queryFn: ({ signal }) => api.getTask(id, { signal }), staleTime: 5 * 60_000 })),
    combine: combineTasks,
  });
  return { ...combined, refetch: () => taskIds.forEach((id) => queryClient.refetchQueries({ queryKey: qk.task(id) })) };
}

/** Exam report (`GET /api/exam-sessions/:id/report`). */
export function useExamReport(sessionId) {
  const api = useApi();
  return useQuery({
    queryKey: qk.examSessions.report(sessionId),
    queryFn: ({ signal }) => api.getExamReport(sessionId, { signal }),
    enabled: Number.isInteger(sessionId),
    staleTime: 0,
  });
}
