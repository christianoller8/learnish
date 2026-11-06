import { useEffect, useRef, useState } from 'react';

/**
 * Countdown that does not drift when the tab is throttled: it measures against a deadline, not ticks.
 * Mount it with a `key` per phase (a new key restarts it). While `running` is false it holds its value.
 * `onDone` fires once when it reaches zero.
 *
 * @param {{ ms: number, running: boolean, onDone?: () => void, tickMs?: number }} options
 * @returns {{ remainingMs: number, seconds: number }} `seconds` is rounded up, like a clock face
 */
export function useCountdown({ ms, running, onDone, tickMs = 100 }) {
  const [remainingMs, setRemainingMs] = useState(ms);
  const remaining = useRef(ms);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    if (!running || remaining.current <= 0) return undefined;
    const deadline = Date.now() + remaining.current;
    const interval = setInterval(() => {
      const left = Math.max(0, deadline - Date.now());
      remaining.current = left;
      setRemainingMs(left);
      if (left === 0) {
        clearInterval(interval);
        done.current?.();
      }
    }, tickMs);
    return () => clearInterval(interval);
  }, [running, tickMs]);

  return { remainingMs, seconds: Math.ceil(remainingMs / 1000) };
}
