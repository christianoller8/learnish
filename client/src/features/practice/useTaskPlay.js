import { useCallback, useMemo, useReducer, useRef, useState } from 'react';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { useRewardingMutation } from '../../lib/query/useRewardingMutation.js';
import { qk } from '../../lib/query/keys.js';
import { useSound } from '../../lib/sound/useSound.js';
import { toast } from '../../lib/toast/store.js';
import { soundForResults } from './answerSound.js';
import { answerReducer, buildQuestions, emptyCount, initialAnswerState, pendingToSubmit, summarize } from './answerState.js';

/**
 * State machine of a practice session on one task (ARCHITECTURE §6.3):
 *  - the session is created lazily with the first submission, so opening and leaving a task leaves nothing behind;
 *  - choice answers are graded the moment they are picked; written answers wait for "Comprobar", which sends
 *    every ungraded question (blank ones count as a miss);
 *  - when everything is graded, `finish()` closes the session and returns the rewards.
 *
 * @param {{ task: any, mode: 'practice'|'review'|'minitest' }} options
 */
export function useTaskPlay({ task, mode }) {
  const api = useApi();
  const questions = useMemo(() => buildQuestions(task), [task]);
  const [state, dispatch] = useReducer(answerReducer, questions, initialAnswerState);
  const [xp, setXp] = useState({});
  const [acceptingId, setAcceptingId] = useState(null);
  const sessionRef = useRef(null);
  const inFlight = useRef(new Set());
  const { play: playSound } = useSound();

  const ensureSession = useCallback(() => {
    if (!sessionRef.current) {
      sessionRef.current = api
        .createPracticeSession({ taskId: task.id, mode })
        .then((data) => data.session)
        .catch((error) => {
          sessionRef.current = null;
          throw error;
        });
    }
    return sessionRef.current;
  }, [api, task.id, mode]);

  const submitMutation = useRewardingMutation(
    async (answers) => {
      const session = await ensureSession();
      return api.submitAnswers(session.id, answers);
    },
    {
      extraInvalidate: [qk.tasks.all, qk.catalog],
      onSuccess: (data, answers) => {
        dispatch({ type: 'graded', results: data.results });
        const sound = soundForResults(data.results);
        if (sound) playSound(sound);
        if (answers.length === 1) setXp((prev) => ({ ...prev, [answers[0].questionId]: data.rewards?.xpGained ?? 0 }));
      },
      onError: (error, answers) => {
        for (const a of answers) inFlight.current.delete(a.questionId);
        if (error?.code === 'ALREADY_ANSWERED') return;
        toast({ kind: 'error', title: 'No he podido corregir', body: errorMessage(error), key: 'practice-submit' });
      },
      onSettled: (_data, _error, answers) => {
        for (const a of answers) inFlight.current.delete(a.questionId);
      },
    },
  );

  const results = state.results;
  const gradedAll = questions.length > 0 && questions.every((q) => results[q.id]);

  const finishMutation = useRewardingMutation(
    async () => {
      const session = await ensureSession();
      return api.finishPracticeSession(session.id);
    },
    {
      perfect: () => questions.length >= 6 && questions.every((q) => results[q.id]?.correct && results[q.id]?.isFirstAttempt),
      extraInvalidate: [qk.tasks.all, qk.catalog, qk.task(task.id)],
      onError: (error) => toast({ kind: 'error', title: 'No he podido cerrar la tarea', body: errorMessage(error), key: 'practice-finish' }),
    },
  );

  const acceptMutation = useRewardingMutation((attemptId) => api.acceptAttempt(attemptId), {
    onSuccess: (data) => dispatch({ type: 'graded', results: [data.result], replace: true }),
    onError: (error) => toast({ kind: 'error', title: 'No he podido marcarla como válida', body: errorMessage(error), key: 'practice-accept' }),
    onSettled: () => setAcceptingId(null),
  });

  const send = useCallback(
    (answers) => {
      const fresh = answers.filter((a) => !inFlight.current.has(a.questionId));
      if (fresh.length === 0) return;
      for (const a of fresh) inFlight.current.add(a.questionId);
      submitMutation.mutate(fresh);
    },
    [submitMutation],
  );

  const setAnswer = useCallback(
    (questionId, response) => {
      const question = questions.find((q) => q.id === questionId);
      if (!question || results[questionId]) return;
      dispatch({ type: 'answer', id: questionId, response });
      if (question.format === 'choice') send([{ questionId, response }]);
    },
    [questions, results, send],
  );

  /** Sends every ungraded question. */
  const submitPending = useCallback(() => send(pendingToSubmit(questions, state.answers, results)), [send, questions, state.answers, results]);

  return {
    questions,
    state,
    dispatch,
    xp,
    setXp,
    setAnswer,
    setCurrent: (index) => dispatch({ type: 'goto', index }),
    emptyBlanks: emptyCount(questions, state.answers, results),
    hasPending: pendingToSubmit(questions, state.answers, results).length > 0,
    submitPending,
    submitting: submitMutation.isPending,
    gradedAll,
    summary: summarize(Object.values(results)),
    finish: () => finishMutation.mutateAsync(),
    finishing: finishMutation.isPending,
    accept: (result) => {
      setAcceptingId(result.attemptId);
      acceptMutation.mutate(result.attemptId);
    },
    acceptingId,
  };
}
