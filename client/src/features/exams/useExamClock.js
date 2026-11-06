import { useCallback, useEffect, useRef, useState } from 'react';
import { warningCrossed } from './logic.js';

/**
 * Countdown of a paper (ARCHITECTURE §6.10): measured against a deadline so it does not drift when the tab is
 * throttled; sends a heartbeat every 5 s and when the page is hidden or closed (`keepalive`), warns at 10, 5
 * and 1 minute and expires once. While `running` is false the value is held (pause).
 *
 * Mount it with a `key` per paper. `initialMs` is the time left when the paper (re)starts; `sync(ms)` replaces
 * the time left with the server's (used when the server reports the timer stopped).
 *
 * @param {{ initialMs: number, running: boolean, onHeartbeat?: (options: { keepalive: boolean }) => void,
 *   onWarning?: (minutes: 10|5|1, remainingMs: number) => void, onExpire?: () => void, heartbeatMs?: number, tickMs?: number }} options
 * @returns {{ remainingMs: number, seconds: number, sync: (ms: number) => void }}
 */
export function useExamClock({ initialMs, running, onHeartbeat, onWarning, onExpire, heartbeatMs = 5000, tickMs = 250 }) {
  const [remainingMs, setRemainingMs] = useState(initialMs);
  const remaining = useRef(initialMs);
  const expired = useRef(false);
  const callbacks = useRef({ onHeartbeat, onWarning, onExpire });
  useEffect(() => {
    callbacks.current = { onHeartbeat, onWarning, onExpire };
  });

  useEffect(() => {
    if (!running) return undefined;
    const deadline = Date.now() + remaining.current;
    const tick = setInterval(() => {
      const previous = remaining.current;
      const left = Math.max(0, deadline - Date.now());
      remaining.current = left;
      setRemainingMs(left);
      const warning = warningCrossed(previous, left);
      if (warning && left > 0) callbacks.current.onWarning?.(warning, left);
      if (left === 0 && !expired.current) {
        expired.current = true;
        callbacks.current.onExpire?.();
      }
    }, tickMs);
    const beat = setInterval(() => callbacks.current.onHeartbeat?.({ keepalive: false }), heartbeatMs);
    const onHide = () => {
      if (document.visibilityState === 'hidden') callbacks.current.onHeartbeat?.({ keepalive: true });
    };
    const onPageHide = () => callbacks.current.onHeartbeat?.({ keepalive: true });
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      clearInterval(tick);
      clearInterval(beat);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [running, heartbeatMs, tickMs]);

  const sync = useCallback((ms) => {
    remaining.current = ms;
    setRemainingMs(ms);
  }, []);

  return { remainingMs, seconds: Math.ceil(remainingMs / 1000), sync };
}
