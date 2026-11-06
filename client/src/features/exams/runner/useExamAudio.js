import { useEffect, useMemo, useRef, useState } from 'react';
import { buildQueue, createSpeechPlayer } from '../../listening/tts.js';
import { useVoices } from '../../listening/useVoices.js';

const wait = (ms, signal) =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });

/**
 * Automatic audio of the Listening paper (ARCHITECTURE §8.13): plays the plan of `buildExamAudioPlan` one
 * segment after another with the gaps it defines, with no controls. When `enabled` goes false (pause) it stops
 * and, on resuming, starts again from the beginning of the segment it was in.
 *
 * @param {{ plan: ReturnType<typeof import('../logic.js').buildExamAudioPlan>, enabled: boolean, onSegment?: (segment: any, index: number) => void }} options
 * @returns {{ status: 'waiting'|'playing'|'gap'|'done'|'unavailable'|'error', segment: any|null, index: number, total: number, voices: ReturnType<typeof useVoices> }}
 */
export function useExamAudio({ plan, enabled, onSegment }) {
  const voices = useVoices();
  const [state, setState] = useState({ status: 'waiting', index: 0 });
  const position = useRef(0);
  const callback = useRef(onSegment);
  useEffect(() => {
    callback.current = onSegment;
  });
  const player = useMemo(() => createSpeechPlayer({ onState: () => {} }), []);
  const unavailable = voices.ready && (!voices.supported || voices.picked.quality === 'none');

  useEffect(() => {
    if (!enabled || !voices.ready || unavailable || plan.length === 0) return undefined;
    const controller = new AbortController();
    (async () => {
      for (let i = position.current; i < plan.length; i += 1) {
        if (controller.signal.aborted) return;
        position.current = i;
        setState({ status: 'playing', index: i });
        callback.current?.(plan[i], i);
        const result = await player.play(buildQueue(plan[i].turns, voices.picked, { rate: voices.rate }));
        if (controller.signal.aborted || result === 'stopped') return;
        if (result === 'error') {
          setState({ status: 'error', index: i });
          return;
        }
        if (plan[i].gapAfterMs > 0 && i < plan.length - 1) {
          setState({ status: 'gap', index: i });
          await wait(plan[i].gapAfterMs, controller.signal);
        }
      }
      if (!controller.signal.aborted) setState({ status: 'done', index: plan.length - 1 });
    })();
    return () => {
      controller.abort();
      player.stop();
    };
  }, [enabled, voices.ready, voices.picked, voices.rate, unavailable, plan, player]);

  const status = unavailable ? 'unavailable' : state.status;
  return { status, segment: plan[state.index] ?? null, index: state.index, total: plan.length, voices };
}
