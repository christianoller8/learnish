import { useId, useState } from 'react';
import { Button, Icon } from '../../design/index.js';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { toast } from '../../lib/toast/store.js';
import { plural } from '../../lib/utils/plural.js';
import { wordCount } from './recognition.js';
import styles from './TranscriptEditor.module.css';

/**
 * Body of `PUT /api/speaking/recordings/:id/transcript` for an edit. Without a saved transcript the text was
 * typed by the learner (`manual`); with one, changing it marks it as `edited` and keeps its engine and confidence.
 * @param {{ text: string, lang: string, engine: string, edited: boolean, confidence: number|null } | null | undefined} existing
 * @param {string} text
 */
export function transcriptPayload(existing, text) {
  const clean = text.trim();
  if (!existing) return { text: clean, lang: 'en-GB', engine: 'manual', edited: false, confidence: null };
  return { text: clean, lang: existing.lang, engine: existing.engine, edited: existing.edited || clean !== existing.text, confidence: existing.confidence };
}

/**
 * Transcript of one take: shown and editable after recording ("Corrige solo lo que el reconocimiento entendió
 * mal"), or typed by hand when the browser could not transcribe.
 * @param {{ recording: { id: number, transcript: any }, onSaved: () => void }} props
 */
export function TranscriptEditor({ recording, onSaved }) {
  const api = useApi();
  const id = useId();
  const saved = recording.transcript ?? null;
  const [text, setText] = useState(saved?.text ?? '');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const clean = text.trim();
  const dirty = clean !== (saved?.text ?? '');
  const automatic = saved?.engine === 'web-speech';

  const save = async () => {
    setBusy(true);
    try {
      await api.saveRecordingTranscript(recording.id, transcriptPayload(saved, text));
      setDone(true);
      onSaved();
    } catch (error) {
      toast({ kind: 'error', title: 'No he podido guardar la transcripción', body: errorMessage(error), key: 'transcript-save' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.editor}>
      <label htmlFor={id} className={styles.label}>
        <Icon name="text" size={16} />
        {saved ? 'Transcripción' : 'Escribe lo que has dicho'}
        {saved && (
          <span className={styles.meta}>
            {automatic ? 'automática' : 'escrita por ti'} · {plural(saved.wordCount, 'palabra', 'palabras')}
            {saved.edited ? ' · corregida' : ''}
          </span>
        )}
      </label>
      <textarea
        id={id}
        className={styles.text}
        lang="en"
        rows={4}
        maxLength={5000}
        value={text}
        placeholder={saved ? undefined : 'Escríbelo en inglés, tal como lo dijiste.'}
        aria-describedby={`${id}-hint`}
        onChange={(event) => {
          setText(event.target.value);
          setDone(false);
        }}
        spellCheck={false}
      />
      <p id={`${id}-hint`} className={styles.hint}>
        {automatic
          ? 'Corrige solo lo que el reconocimiento entendió mal; no añadas lo que no dijiste.'
          : saved
            ? 'Es lo que Claude leerá: déjalo tal como lo dijiste.'
            : 'Opcional. Con la transcripción puedes pedir feedback a Claude sobre esta toma.'}{' '}
        {clean ? <span className="num">{plural(wordCount(clean), 'palabra', 'palabras')}</span> : null}
      </p>
      <div className={styles.actions}>
        <Button size="sm" variant="secondary" loading={busy} done={done && !dirty} doneLabel="Guardada" disabled={!dirty || clean.length === 0} onClick={save}>
          {saved ? 'Guardar cambios' : 'Guardar transcripción'}
        </Button>
      </div>
    </div>
  );
}
