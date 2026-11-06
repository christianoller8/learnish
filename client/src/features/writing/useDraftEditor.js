import { useCallback, useEffect, useRef, useState } from 'react';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { createDraftSaver } from './draftSaver.js';

const backupKey = (taskId, scope) => `learnish.writing.backup.${scope ? `${scope}.` : ''}${taskId}`;

/** Temporary local copy while there is no server (ARCHITECTURE §8.9). Never throws. */
function backupStore(taskId, scope) {
  return {
    get() {
      try {
        return localStorage.getItem(backupKey(taskId, scope)) ?? '';
      } catch {
        return '';
      }
    },
    set(text) {
      try {
        localStorage.setItem(backupKey(taskId, scope), text);
      } catch {
        /* storage blocked */
      }
    },
    clear() {
      try {
        localStorage.removeItem(backupKey(taskId, scope));
      } catch {
        /* storage blocked */
      }
    },
  };
}

/**
 * Text, autosave and conflict handling of the Writing editor.
 *  - the draft is created with the first save (never just by opening the task);
 *  - saves 3 s after typing and on blur, with the draft `version`;
 *  - without server it keeps a local copy and recovers it next time;
 *  - on `STALE_DRAFT` it offers to keep the user's text or take the saved one.
 *
 * @param {{ taskId: string, draft: { id: number, text: string, version: number } | null, scope?: string, examSessionId?: number }} options  `scope` separates the local copy of exam drafts from practice ones
 */
export function useDraftEditor({ taskId, draft, scope, examSessionId }) {
  const api = useApi();
  const [store] = useState(() => backupStore(taskId, scope));
  const draftRef = useRef(draft);
  const [status, setStatus] = useState({ kind: 'idle' });
  const [{ initialText, saver }] = useState(() => {
    const backup = store.get();
    const serverText = draft?.text ?? '';
    const initial = backup && backup !== serverText ? backup : serverText;
    const instance = createDraftSaver({
      version: draft?.version ?? 0,
      onStatus: (next) => setStatus(next),
      storage: { set: (value) => store.set(value), clear: () => store.clear() },
      save: async ({ text: body, version }) => {
        let current = draftRef.current;
        let usedVersion = version;
        if (!current) {
          const created = await api.createWritingSubmission({ taskId, ...(examSessionId ? { examSessionId } : {}) });
          current = created.submission;
          draftRef.current = current;
          usedVersion = current.version;
        }
        const saved = await api.saveWritingDraft(current.id, { text: body, version: usedVersion });
        draftRef.current = { ...current, version: saved.submission.version };
        return { version: saved.submission.version };
      },
    });
    instance.setSaved(serverText, draft?.version ?? 0);
    if (initial !== serverText) instance.change(initial);
    return { initialText: initial, saver: instance };
  });
  const [text, setTextState] = useState(initialText);

  useEffect(() => {
    saver.activate();
    const onHide = () => {
      saver.flush();
    };
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onHide);
      saver.flush();
      saver.dispose();
    };
  }, [saver]);

  const setText = useCallback(
    (value) => {
      setTextState(value);
      saver.change(value);
    },
    [saver],
  );

  /** Another tab changed the draft: keep my text or take the saved one. */
  const resolveStale = useCallback(
    async (keep) => {
      const id = draftRef.current?.id;
      if (id == null) return;
      const latest = (await api.getWritingSubmission(id)).submission;
      draftRef.current = { ...draftRef.current, version: latest.version };
      if (keep === 'mine') saver.resolveStale({ version: latest.version });
      else {
        saver.resolveStale({ version: latest.version, text: latest.text });
        setTextState(latest.text);
      }
      setStatus({ kind: 'saved', at: Date.now() });
    },
    [api, saver],
  );

  /** Saves what is pending and returns the draft `{ id, version }` to submit, or null if nothing is saved. */
  const flushAndGet = useCallback(async () => {
    await saver.flush();
    const current = draftRef.current;
    return current ? { id: current.id, version: saver.getVersion() } : null;
  }, [saver]);

  const flush = useCallback(() => saver.flush(), [saver]);
  const clearBackup = useCallback(() => store.clear(), [store]);

  return { text, setText, status, flush, flushAndGet, resolveStale, clearBackup };
}
