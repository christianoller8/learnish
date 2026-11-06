import { useQueries, useQuery } from '@tanstack/react-query';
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
 * cache after the screen closes. Pass `enabled: false` once it is loaded so invalidations skip it too.
 */
export function useExamSession(sessionId, options = {}) {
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
    enabled: Number.isInteger(sessionId) && options.enabled !== false,
  });
}

/** Completed or finished sessions (`GET /api/exam-sessions`). */
export function useExamSessions(filters = {}) {
  const api = useApi();
  return useQuery({ queryKey: qk.examSessions.list(filters), queryFn: ({ signal }) => api.listExamSessions(filters, { signal }) });
}

/**
 * Public tasks by id, in order. `data` is the array of tasks once all are loaded, else null.
 * @param {string[]} taskIds
 */
export function useExamTasks(taskIds) {
  const api = useApi();
  const results = useQueries({
    queries: taskIds.map((id) => ({ queryKey: qk.task(id), queryFn: ({ signal }) => api.getTask(id, { signal }), staleTime: 5 * 60_000 })),
  });
  const done = results.length > 0 && results.every((r) => r.data);
  return {
    data: done ? results.map((r) => r.data.task) : null,
    isPending: results.some((r) => r.isPending),
    error: results.find((r) => r.error)?.error ?? null,
    refetch: () => results.forEach((r) => r.refetch()),
  };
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
