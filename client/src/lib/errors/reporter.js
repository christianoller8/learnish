import { ApiError } from '../api/errors.js';

const MAX_PER_SESSION = 10;

/**
 * Client error reporter (ARCHITECTURE §8.10): window.onerror, unhandledrejection and ErrorBoundaries send
 * `POST /api/client-errors` with message, stack and route only (no personal data), without retries and at
 * most 10 per session. It never throws.
 * @param {{ api: { reportClientError: (entry: { message: string, stack?: string, route?: string }) => Promise<unknown> }, getRoute?: () => string, limit?: number }} options
 */
export function createErrorReporter({ api, getRoute = () => '', limit = MAX_PER_SESSION }) {
  let sent = 0;
  const seen = new Set();

  function report(error) {
    try {
      if (error instanceof ApiError && error.status === 0) return;
      if (sent >= limit) return;
      const message = String(error instanceof Error ? error.message : typeof error === 'string' ? error : 'Error desconocido').slice(0, 2000);
      const stack = error instanceof Error && error.stack ? error.stack.slice(0, 8000) : undefined;
      const fingerprint = message;
      if (seen.has(fingerprint)) return;
      seen.add(fingerprint);
      sent += 1;
      const entry = { message, route: getRoute().slice(0, 200) };
      if (stack) entry.stack = stack;
      Promise.resolve(api.reportClientError(entry)).catch(() => {});
    } catch {
      /* reporting must never break the app */
    }
  }

  /**
   * Installs `error` and `unhandledrejection` listeners. Returns the uninstall function.
   * @param {Window} target
   */
  function install(target = window) {
    const onError = (event) => report(event.error ?? event.message);
    const onRejection = (event) => report(event.reason);
    target.addEventListener('error', onError);
    target.addEventListener('unhandledrejection', onRejection);
    return () => {
      target.removeEventListener('error', onError);
      target.removeEventListener('unhandledrejection', onRejection);
    };
  }

  return { report, install };
}
