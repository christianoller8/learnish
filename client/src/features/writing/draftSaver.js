import { errorMessage, isNetworkError } from '../../lib/api/errors.js';

/**
 * @typedef {{ kind: 'dirty' } | { kind: 'saving' } | { kind: 'saved', at: number } | { kind: 'offline' } | { kind: 'stale' } | { kind: 'error', message: string }} SaveStatus
 */

/**
 * Autosave of a Writing draft (ARCHITECTURE §7.8): saves 3 s after the last keystroke and on demand (blur,
 * submit), always sending the last known `version`. While the server is unreachable it keeps a local copy and
 * retries; a `STALE_DRAFT` conflict (another tab changed it) stops autosaving until `resolveStale`.
 * Framework-free so it can be tested with fake timers.
 *
 * @param {{ save: (input: { text: string, version: number }) => Promise<{ version: number }>, onStatus?: (status: SaveStatus) => void,
 *   version: number, delayMs?: number, offlineRetryMs?: number, errorRetryMs?: number,
 *   storage?: { set?: (text: string) => void, clear?: () => void }, now?: () => number }} options
 */
export function createDraftSaver({ save, onStatus, version, delayMs = 3000, offlineRetryMs = 5000, errorRetryMs = 10_000, storage, now = Date.now }) {
  let text = '';
  let savedText = '';
  let current = version;
  let saving = null;
  let timer = null;
  let retryTimer = null;
  let stale = false;
  let disposed = false;

  const emit = (status) => {
    if (!disposed) onStatus?.(status);
  };
  const schedule = (ms) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      flush();
    }, ms);
  };

  /** One save of the text as it is now. Resolves true when the server stored it, false when it failed. */
  async function saveOnce() {
    const sending = text;
    emit({ kind: 'saving' });
    try {
      const result = await save({ text: sending, version: current });
      current = result.version;
      savedText = sending;
      storage?.clear?.();
      emit({ kind: 'saved', at: now() });
      return true;
    } catch (error) {
      if (error?.code === 'STALE_DRAFT') {
        stale = true;
        emit({ kind: 'stale' });
      } else if (isNetworkError(error)) {
        storage?.set?.(text);
        emit({ kind: 'offline' });
        retryTimer = setTimeout(flush, offlineRetryMs);
      } else {
        emit({ kind: 'error', message: errorMessage(error) });
        retryTimer = setTimeout(flush, errorRetryMs);
      }
      return false;
    }
  }

  /**
   * Saves now (no-op when nothing changed). Keeps saving until what the server has equals the current text, so a
   * caller that awaits it (submit) never leaves with an older text than the editor holds. Resolves when the text
   * is saved, a save failed, or the draft went stale.
   */
  function flush() {
    clearTimeout(timer);
    clearTimeout(retryTimer);
    if (disposed || stale) return Promise.resolve();
    if (saving) return saving;
    if (text === savedText) return Promise.resolve();
    saving = (async () => {
      try {
        while (!disposed && !stale && text !== savedText) {
          if (!(await saveOnce())) break;
        }
      } finally {
        saving = null;
      }
    })();
    return saving;
  }

  return {
    /** The text in the editor changed. */
    change(next) {
      text = next;
      if (stale) return;
      if (text === savedText) {
        clearTimeout(timer);
        return;
      }
      emit({ kind: 'dirty' });
      schedule(delayMs);
    },
    flush,
    /** Marks `value` as already stored on the server (initial load). */
    setSaved(value, serverVersion) {
      text = value;
      savedText = value;
      if (serverVersion != null) current = serverVersion;
    },
    getVersion: () => current,
    /** After a STALE_DRAFT: adopt the server's version and resume autosaving with the user's text. */
    resolveStale({ version: serverVersion, text: serverText }) {
      stale = false;
      current = serverVersion;
      if (serverText != null) {
        text = serverText;
        savedText = serverText;
      }
      if (text !== savedText) schedule(delayMs);
    },
    isStale: () => stale,
    /** Re-arms a disposed saver (React StrictMode mounts, unmounts and mounts again). */
    activate() {
      disposed = false;
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
      clearTimeout(retryTimer);
    },
  };
}
