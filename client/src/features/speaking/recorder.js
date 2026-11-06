import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';

/** Recorder state machine (ARCHITECTURE §8.14): idle → requesting → recording → stopping → ready | error. */

const MIME_CHAIN = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];

/**
 * First audio type the browser can record, in the order the server accepts them.
 * @param {((type: string) => boolean) | undefined} isTypeSupported  `MediaRecorder.isTypeSupported`
 * @returns {string | null}
 */
export function pickMimeType(isTypeSupported) {
  if (typeof isTypeSupported !== 'function') return null;
  return MIME_CHAIN.find((type) => isTypeSupported(type)) ?? null;
}

/** @typedef {{ status: 'idle'|'requesting'|'recording'|'stopping'|'ready'|'error', blob: Blob|null, durationMs: number, error: string|null }} RecorderState */

/** @type {RecorderState} */
export const initialRecorderState = { status: 'idle', blob: null, durationMs: 0, error: null };

/**
 * @param {RecorderState} state
 * @param {{ type: 'request' } | { type: 'granted' } | { type: 'stop' } | { type: 'stopped', blob: Blob, durationMs: number } | { type: 'error', kind: string } | { type: 'reset' }} event
 * @returns {RecorderState}
 */
export function recorderReducer(state, event) {
  switch (event.type) {
    case 'request':
      return state.status === 'idle' || state.status === 'ready' || state.status === 'error' ? { status: 'requesting', blob: null, durationMs: 0, error: null } : state;
    case 'granted':
      return state.status === 'requesting' ? { ...state, status: 'recording' } : state;
    case 'stop':
      return state.status === 'recording' ? { ...state, status: 'stopping' } : state;
    case 'stopped':
      return state.status === 'stopping' ? { status: 'ready', blob: event.blob, durationMs: event.durationMs, error: null } : state;
    case 'error':
      return state.status === 'idle' || state.status === 'ready' ? state : { status: 'error', blob: null, durationMs: 0, error: event.kind };
    case 'reset':
      return initialRecorderState;
    default:
      return state;
  }
}

/**
 * Kind of failure from a `getUserMedia` / `MediaRecorder` error.
 * @param {any} error
 * @returns {'denied'|'no-device'|'busy'|'failed'}
 */
export function errorKind(error) {
  const name = error?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'no-device';
  if (name === 'NotReadableError') return 'busy';
  return 'failed';
}

/** Spanish message for an error kind; every one ends by saying the part can be done without recording. */
export function recorderErrorMessage(kind) {
  const tail = ' Puedes hacer la parte igualmente y autoevaluarte sin grabar.';
  switch (kind) {
    case 'denied':
      return `No tengo permiso para usar el micrófono. Actívalo en el candado de la barra de direcciones.${tail}`;
    case 'no-device':
      return `No encuentro ningún micrófono conectado.${tail}`;
    case 'busy':
      return `El micrófono lo está usando otra aplicación.${tail}`;
    case 'unsupported':
      return `Este navegador no puede grabar audio.${tail}`;
    default:
      return `No he podido grabar.${tail}`;
  }
}

/**
 * Microphone recorder with permission and error states. `start()` asks for the microphone and records;
 * `stop()` (or `maxMs`) ends the take and leaves the blob in `state`. The microphone is released as soon
 * as the take ends. `level` (0-1) follows the input volume when Web Audio is available.
 *
 * @param {{ maxMs?: number }} options
 */
export function useRecorder({ maxMs = 180_000 } = {}) {
  const [state, dispatch] = useReducer(recorderReducer, initialRecorderState);
  const [level, setLevel] = useState(0);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const startedAt = useRef(0);
  const timer = useRef(null);
  const meter = useRef(null);
  const mounted = useRef(true);
  const requesting = useRef(false);
  const token = useRef(0);
  const supported = useMemo(() => typeof MediaRecorder !== 'undefined' && typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia), []);

  const release = useCallback(() => {
    clearTimeout(timer.current);
    meter.current?.();
    meter.current = null;
    setLevel(0);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    requesting.current = false;
  }, []);

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;
    clearTimeout(timer.current);
    dispatch({ type: 'stop' });
    recorder.stop();
  }, []);

  const start = useCallback(async () => {
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      dispatch({ type: 'request' });
      dispatch({ type: 'error', kind: 'unsupported' });
      return false;
    }
    // One take at a time: ignore a start while the microphone is being asked for or is recording.
    if (requesting.current) return false;
    requesting.current = true;
    const myToken = (token.current += 1);
    dispatch({ type: 'request' });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current || myToken !== token.current) {
        // Unmounted (or superseded) while the permission was pending: give the microphone back.
        stream.getTracks().forEach((track) => track.stop());
        return false;
      }
      streamRef.current = stream;
      const mimeType = pickMimeType(MediaRecorder.isTypeSupported?.bind(MediaRecorder));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks = [];
      recorder.ondataavailable = (event) => {
        if (event.data?.size > 0) chunks.push(event.data);
      };
      recorder.onerror = (event) => {
        release();
        dispatch({ type: 'error', kind: errorKind(event?.error) });
      };
      recorder.onstop = () => {
        const durationMs = Math.max(0, Date.now() - startedAt.current);
        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
        release();
        dispatch({ type: 'stopped', blob, durationMs });
      };
      recorderRef.current = recorder;
      startedAt.current = Date.now();
      recorder.start();
      dispatch({ type: 'granted' });
      timer.current = setTimeout(stop, maxMs);

      const AudioCtx = typeof window !== 'undefined' ? window.AudioContext ?? window.webkitAudioContext : undefined;
      if (AudioCtx) {
        const context = new AudioCtx();
        const analyser = context.createAnalyser();
        analyser.fftSize = 256;
        context.createMediaStreamSource(stream).connect(analyser);
        const data = new Uint8Array(analyser.fftSize);
        const interval = setInterval(() => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (const v of data) sum += ((v - 128) / 128) ** 2;
          setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4));
        }, 90);
        meter.current = () => {
          clearInterval(interval);
          context.close?.();
        };
      }
      return true;
    } catch (error) {
      if (!mounted.current || myToken !== token.current) return false;
      release();
      dispatch({ type: 'error', kind: errorKind(error) });
      return false;
    }
  }, [maxMs, release, stop]);

  const reset = useCallback(() => dispatch({ type: 'reset' }), []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      token.current += 1;
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.onstop = null;
        recorder.stop();
      }
      release();
    };
  }, [release]);

  return { state, level, supported, start, stop, reset };
}
