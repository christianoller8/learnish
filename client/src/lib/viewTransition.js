import { flushSync } from 'react-dom';

/**
 * Runs a synchronous state update inside `document.startViewTransition()` so the browser interpolates
 * snapshots of the elements that carry a `view-transition-name`. React must commit inside the callback,
 * hence `flushSync`. Without the API, with reduced motion or with `animate: false` (keyboard shortcuts:
 * actions repeated all day never animate) the update just runs.
 * @param {() => void} update
 * @param {{ reduced?: boolean, animate?: boolean }} [options]
 */
export function runWithViewTransition(update, { reduced = false, animate = true } = {}) {
  if (!animate || reduced || typeof document === 'undefined' || typeof document.startViewTransition !== 'function') {
    update();
    return;
  }
  document.startViewTransition(() => {
    flushSync(update);
  });
}
