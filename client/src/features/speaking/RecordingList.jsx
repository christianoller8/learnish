import { useState } from 'react';
import { Banner, Button, ConfirmDialog, Icon } from '../../design/index.js';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { toast } from '../../lib/toast/store.js';
import { formatClock } from '../../lib/utils/format.js';
import { TranscriptEditor } from './TranscriptEditor.jsx';
import styles from './RecordingList.module.css';

/**
 * Recordings of a task: listen to each one and delete it (with confirmation). Failed uploads of this
 * session appear first with a retry button, so no take is lost to a bad moment of the server.
 *
 * @param {{ recordings: { id: number, promptIndex: number|null, durationMs: number, createdAt: number }[],
 *   labels?: Record<number, string>, failed?: { promptIndex: number, durationMs: number, localUrl: string, error: string }[],
 *   onRetry?: (promptIndex: number) => void, onDeleted: () => void, title?: string, onTranscriptSaved?: () => void }} props
 *   With `onTranscriptSaved` every recording shows its transcript (R19) so it can be corrected or typed by hand.
 */
export function RecordingList({ recordings, labels = {}, failed = [], onRetry, onDeleted, title = 'Tus grabaciones', onTranscriptSaved }) {
  const api = useApi();
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const remove = async () => {
    if (!confirm) return;
    setDeleting(true);
    try {
      await api.deleteRecording(confirm.id);
      onDeleted();
      setConfirm(null);
    } catch (error) {
      toast({ kind: 'error', title: 'No he podido borrar la grabación', body: errorMessage(error), key: 'recording-delete' });
    } finally {
      setDeleting(false);
    }
  };

  if (recordings.length === 0 && failed.length === 0) return null;
  return (
    <section className={styles.list} aria-labelledby="recordings-title">
      <h2 id="recordings-title" className="t-h3">
        {title}
      </h2>
      {failed.map((take) => (
        <div key={`failed-${take.promptIndex}`} className={styles.item}>
          <Banner
            kind="error"
            title={`${labels[take.promptIndex] ?? `Toma ${take.promptIndex + 1}`}: no se ha subido`}
            action={
              <Button size="sm" variant="secondary" onClick={() => onRetry?.(take.promptIndex)}>
                Reintentar
              </Button>
            }
          >
            {take.error}
          </Banner>
          {/* eslint-disable-next-line jsx-a11y/media-has-caption -- the learner's own voice, nothing to caption */}
          <audio controls src={take.localUrl} aria-label="Escuchar la toma sin subir" />
        </div>
      ))}
      {recordings.map((recording) => (
        <div key={recording.id} className={styles.item}>
          <div className={styles.head}>
            <span className={styles.name}>{recording.promptIndex != null ? (labels[recording.promptIndex] ?? `Toma ${recording.promptIndex + 1}`) : 'Grabación'}</span>
            <span className={styles.meta}>
              <Icon name="clock" size={16} /> {formatClock(Math.round(recording.durationMs / 1000))}
            </span>
            <Button variant="ghost" size="sm" icon="trash" label="Borrar la grabación" onClick={() => setConfirm(recording)} />
          </div>
          {/* eslint-disable-next-line jsx-a11y/media-has-caption -- the learner's own voice, nothing to caption */}
          <audio controls preload="none" src={api.recordingAudioUrl(recording.id)} aria-label={`Escuchar ${labels[recording.promptIndex] ?? 'la grabación'}`} />
          {onTranscriptSaved && <TranscriptEditor key={`${recording.id}:${recording.transcript?.savedAt ?? 0}`} recording={recording} onSaved={onTranscriptSaved} />}
        </div>
      ))}
      <ConfirmDialog
        open={Boolean(confirm)}
        title="¿Borrar esta grabación?"
        text="Se elimina de tu PC y no se puede recuperar. Tu autoevaluación y tu XP no cambian."
        confirmLabel="Borrar"
        danger
        loading={deleting}
        onCancel={() => setConfirm(null)}
        onConfirm={remove}
      />
    </section>
  );
}
