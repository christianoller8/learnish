import { useEffect, useMemo, useRef, useState } from 'react';
import { buildQueue, createSpeechPlayer } from '../../../lib/speech/tts.js';
import { useVoices } from '../../../lib/speech/useVoices.js';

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
 * and, on resuming, starts again from the beginning of the segment it was in (never after it finished). The
 * effect depends on the content of the plan, not on its identity, and the voice and rate are read when each
 * segment starts: changing them mid-play never restarts the current segment.
 *
 * @param {{ plan: ReturnType<typeof import('../logic.js').buildExamAudioPlan>, enabled: boolean, onSegment?: (segment: any, index: number) => void }} options
 * @returns {{ status: 'waiting'|'playing'|'gap'|'done'|'unavailable'|'error', segment: any|null, index: number, total: number, voices: ReturnType<typeof useVoices> }}
 */
export function useExamAudio({ plan, enabled, onSegment }) {
  const voices = useVoices();
  const [state, setState] = useState({ status: 'waiting', index: 0 });
  const position = useRef(0);
  const notified = useRef(-1);
  const callback = useRef(onSegment);
  const latest = useRef({ plan, picked: voices.picked, rate: voices.rate });
  useEffect(() => {
    callback.current = onSegment;
    latest.current = { plan, picked: voices.picked, rate: voices.rate };
  });
  const planKey = plan.map((s) => `${s.taskIndex}.${s.part}.${s.pass}.${s.label}.${s.gapAfterMs}`).join('|');
  const total = plan.length;
  const player = useMemo(() => createSpeechPlayer({ onState: () => {} }), []);
  const unavailable = voices.ready && (!voices.supported || voices.picked.quality === 'none');

  useEffect(() => {
    if (!enabled || !voices.ready || unavailable || total === 0) return undefined;
    const controller = new AbortController();
    (async () => {
      for (let i = position.current; i < total; i += 1) {
        const { plan: segments } = latest.current;
        if (controller.signal.aborted) return;
        position.current = i;
        setState({ status: 'playing', index: i });
        // Only a segment that starts for the first time is announced: restarting it after a pause is not news.
        if (notified.current !== i) {
          notified.current = i;
          callback.current?.(segments[i], i);
        }
        const result = await player.play(buildQueue(segments[i].turns, latest.current.picked, { rate: latest.current.rate }));
        if (controller.signal.aborted || result === 'stopped') return;
        if (result === 'error') {
          setState({ status: 'error', index: i });
          return;
        }
        position.current = i + 1;
        if (segments[i].gapAfterMs > 0 && i < total - 1) {
          setState({ status: 'gap', index: i });
          await wait(segments[i].gapAfterMs, controller.signal);
        }
      }
      if (!controller.signal.aborted) {
        position.current = total;
        setState({ status: 'done', index: total - 1 });
      }
    })();
    return () => {
      controller.abort();
      player.stop();
    };
  }, [enabled, voices.ready, unavailable, planKey, total, player]);

  const status = unavailable ? 'unavailable' : state.status;
  return { status, segment: plan[state.index] ?? null, index: state.index, total, voices };
}
