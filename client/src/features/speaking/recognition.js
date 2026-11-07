import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';

/**
 * Browser speech recognition for the Speaking takes (R19). The reducer and the controller are plain
 * functions tested with a fake `SpeechRecognition`; `useRecognition` is the thin React hook.
 *
 * Status: idle → listening → final (stopped), or → manual when the browser cannot transcribe (the learner
 * types the text instead). Browser sessions end by themselves every now and then: the controller restarts
 * them while the learner is still speaking and the reducer keeps accumulating the final results.
 */

/** Errors that mean "automatic transcription is not available": go to manual mode. */
export const MANUAL_ERRORS = ['not-allowed', 'service-not-allowed', 'network', 'audio-capture'];

/** @typedef {{ status: 'idle'|'listening'|'final'|'manual', finals: string[], interim: string, confidences: number[], error: string|null }} RecognitionState */

/** @type {RecognitionState} */
export const initialRecognition = { status: 'idle', finals: [], interim: '', confidences: [], error: null };

/** Moves unsettled words to the finals (nothing heard is thrown away when a session ends). */
function flush(state) {
  const text = state.interim.trim();
  return { ...state, finals: text ? [...state.finals, text] : state.finals, interim: '' };
}

/**
 * @param {RecognitionState} state
 * @param {{ type: 'start' } | { type: 'interim', text: string } | { type: 'final', text: string, confidence?: number } | { type: 'end' } | { type: 'stop' } | { type: 'error', code: string } | { type: 'reset' }} event
 * @returns {RecognitionState}
 */
export function recognitionReducer(state, event) {
  switch (event.type) {
    case 'start':
      return { ...initialRecognition, status: 'listening' };
    case 'interim':
      return state.status === 'listening' ? { ...state, interim: event.text } : state;
    case 'final': {
      if (state.status !== 'listening') return state;
      const text = event.text.trim();
      if (!text) return { ...state, interim: '' };
      return {
        ...state,
        finals: [...state.finals, text],
        confidences: Number.isFinite(event.confidence) && event.confidence > 0 ? [...state.confidences, event.confidence] : state.confidences,
        interim: '',
      };
    }
    case 'end':
      return state.status === 'listening' ? flush(state) : state;
    case 'stop':
      return state.status === 'listening' ? { ...flush(state), status: 'final' } : state;
    case 'error':
      return state.status === 'listening' && MANUAL_ERRORS.includes(event.code) ? { ...flush(state), status: 'manual', error: event.code } : state;
    case 'reset':
      return initialRecognition;
    default:
      return state;
  }
}

/** Everything said so far, one line. @param {RecognitionState} state */
export function transcriptOf(state) {
  return [...state.finals, state.interim].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

/** Mean confidence of the final results (0-1, two decimals) or null when the browser gave none. @param {RecognitionState} state */
export function averageConfidence(state) {
  if (state.confidences.length === 0) return null;
  const mean = state.confidences.reduce((sum, value) => sum + value, 0) / state.confidences.length;
  return Math.round(mean * 100) / 100;
}

/** Words separated by spaces (the server counts the same way). @param {string} text */
export function wordCount(text) {
  return String(text ?? '').trim().split(/\s+/).filter(Boolean).length;
}

/** The browser's recognition constructor, if any. */
export function getRecognitionCtor() {
  return globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition ?? null;
}

const STOP_GRACE_MS = 2000;
const MAX_EMPTY_RESTARTS = 8;

/**
 * Wraps one `SpeechRecognition` configured for British English with continuous and interim results.
 * `onEvent` receives reducer events. A session that ends by itself is restarted while `start()` is in force;
 * `stop()` waits for the late final results (the browser sends them before `onend`) and then reports `stop`.
 *
 * @param {{ Ctor?: any, lang?: string, onEvent: (event: any) => void }} options
 */
export function createRecognition({ Ctor = getRecognitionCtor(), lang = 'en-GB', onEvent }) {
  if (!Ctor) return { supported: false, start() {}, stop() {}, abort() {} };

  let current = null;
  let wanted = false;
  let heardSinceRestart = true;
  let emptyEnds = 0;
  let stopTimer = null;

  const open = () => {
    const recognition = new Ctor();
    current = recognition;
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      heardSinceRestart = true;
      emptyEnds = 0;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const item = event.results[i];
        const best = item[0];
        if (item.isFinal) onEvent({ type: 'final', text: best.transcript, confidence: best.confidence });
        else interim += best.transcript;
      }
      onEvent({ type: 'interim', text: interim });
    };
    recognition.onerror = (event) => {
      if (current !== recognition) return;
      onEvent({ type: 'error', code: event?.error ?? 'unknown' });
      if (MANUAL_ERRORS.includes(event?.error)) wanted = false;
    };
    recognition.onend = () => {
      if (current !== recognition) return;
      onEvent({ type: 'end' });
      if (!wanted) {
        clearTimeout(stopTimer);
        onEvent({ type: 'stop' });
        return;
      }
      emptyEnds = heardSinceRestart ? 0 : emptyEnds + 1;
      if (emptyEnds >= MAX_EMPTY_RESTARTS) {
        wanted = false;
        onEvent({ type: 'error', code: 'network' });
        return;
      }
      heardSinceRestart = false;
      try {
        open();
      } catch {
        wanted = false;
        onEvent({ type: 'error', code: 'network' });
      }
    };
    recognition.start();
  };

  return {
    supported: true,
    start() {
      wanted = true;
      heardSinceRestart = true;
      emptyEnds = 0;
      try {
        open();
      } catch {
        wanted = false;
        onEvent({ type: 'error', code: 'network' });
      }
    },
    stop() {
      if (!current) return;
      wanted = false;
      try {
        current.stop();
      } catch {
        /* InvalidStateError: the grace timer still closes the take */
      }
      clearTimeout(stopTimer);
      stopTimer = setTimeout(() => {
        if (current) {
          const recognition = current;
          current = null;
          recognition.onend = null;
          recognition.onresult = null;
          recognition.onerror = null;
          try {
            recognition.abort?.();
          } catch {
            /* already closed */
          }
          onEvent({ type: 'stop' });
        }
      }, STOP_GRACE_MS);
    },
    abort() {
      wanted = false;
      clearTimeout(stopTimer);
      const recognition = current;
      current = null;
      if (recognition) {
        recognition.onend = null;
        recognition.onresult = null;
        recognition.onerror = null;
        try {
          recognition.abort?.();
        } catch {
          /* already closed */
        }
      }
    },
  };
}

/**
 * Recognition for one take. `start()` clears the previous text and listens; `stop()` ends it (the state moves
 * to `final` once the late results are in); `text` and `confidence` follow the state.
 * @param {{ lang?: string }} [options]
 */
export function useRecognition({ lang = 'en-GB' } = {}) {
  const [state, dispatch] = useReducer(recognitionReducer, initialRecognition);
  const controller = useRef(null);
  const supported = useMemo(() => Boolean(getRecognitionCtor()), []);

  const start = useCallback(() => {
    if (!supported) return false;
    controller.current?.abort();
    dispatch({ type: 'start' });
    controller.current = createRecognition({ lang, onEvent: dispatch });
    controller.current.start();
    return true;
  }, [supported, lang]);
  const stop = useCallback(() => controller.current?.stop(), []);
  const reset = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    dispatch({ type: 'reset' });
  }, []);

  useEffect(
    () => () => {
      controller.current?.abort();
    },
    [],
  );

  return { supported, state, text: transcriptOf(state), confidence: averageConfidence(state), start, stop, reset };
}
