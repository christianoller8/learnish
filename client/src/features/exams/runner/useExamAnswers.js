import { useCallback, useEffect, useRef, useState } from 'react';
import { useApi } from '../../../lib/api/ApiProvider.jsx';
import { answerBatches } from '../logic.js';

const SAVE_DELAY_MS = 800;
const RETRY_MS = 5000;

/**
 * Answers of an objective paper (Reading and Use of English, Listening) held in memory and saved to the server
 * (`PUT /api/exam-sessions/:id/answers`) 0.8 s after the last change and on demand. A failed save keeps the
 * answers and retries; `flush()` resolves once everything pending was sent (or rejects if it could not).
 *
 * @param {{ sessionId: number, initial: Record<string, any> }} options
 * @returns {{ answers: Record<string, any>, setAnswer: (questionId: string, response: any) => void, flush: () => Promise<void>, saving: boolean, offline: boolean }}
 */
export function useExamAnswers({ sessionId, initial }) {
  const api = useApi();
  const [answers, setAnswers] = useState(initial ?? {});
  const [saving, setSaving] = useState(false);
  const [offline, setOffline] = useState(false);
  const latest = useRef(answers);
  const dirty = useRef(new Set());
  const timer = useRef(null);
  const inFlight = useRef(null);
  const sendRef = useRef(null);

  const send = useCallback(async () => {
    clearTimeout(timer.current);
    if (inFlight.current) await inFlight.current;
    const ids = [...dirty.current];
    if (ids.length === 0) return;
    const snapshot = latest.current;
    setSaving(true);
    const run = (async () => {
      try {
        for (const batch of answerBatches(ids, snapshot)) await api.saveExamAnswers(sessionId, batch);
        for (const id of ids) if (latest.current[id] === snapshot[id]) dirty.current.delete(id);
        setOffline(false);
      } catch (error) {
        setOffline(true);
        timer.current = setTimeout(() => sendRef.current?.().catch(() => {}), RETRY_MS);
        throw error;
      } finally {
        setSaving(false);
        inFlight.current = null;
      }
    })();
    inFlight.current = run.catch(() => {});
    await run;
    // Something changed while saving: send that too.
    if (dirty.current.size > 0) timer.current = setTimeout(() => sendRef.current?.().catch(() => {}), SAVE_DELAY_MS);
  }, [api, sessionId]);

  useEffect(() => {
    sendRef.current = send;
  });

  const setAnswer = useCallback((questionId, response) => {
    latest.current = { ...latest.current, [questionId]: response };
    setAnswers(latest.current);
    dirty.current.add(questionId);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => sendRef.current?.().catch(() => {}), SAVE_DELAY_MS);
  }, []);

  useEffect(() => {
    const pending = dirty.current;
    const onHide = () => {
      if (pending.size > 0) sendRef.current?.().catch(() => {});
    };
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      clearTimeout(timer.current);
      if (pending.size > 0) sendRef.current?.().catch(() => {});
    };
  }, []);

  return { answers, setAnswer, flush: send, saving, offline };
}
