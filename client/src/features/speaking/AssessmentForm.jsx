import { useId, useState } from 'react';
import { AnimatedNumber, Button, Icon } from '../../design/index.js';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { qk } from '../../lib/query/keys.js';
import { useRewardingMutation } from '../../lib/query/useRewardingMutation.js';
import { toast } from '../../lib/toast/store.js';
import { RubricRow } from '../writing/RubricRow.jsx';
import { allScored } from '../writing/rubric.js';
import { SPEAKING_CRITERIA, speakingRaw } from './rubric.js';
import styles from './SpeakingTaskPage.module.css';

/**
 * Five-criteria Speaking self assessment (`POST /api/speaking/assessments`). `target` is `{ taskId }` for a
 * practice task or `{ examSessionId }` for the whole Speaking paper of a mock exam. `renderDone` draws what
 * follows once it is saved (it receives the saved assessment).
 *
 * @param {{ target: { taskId: string } | { examSessionId: number }, lead?: string, onSaved?: (data: any) => void,
 *   renderDone: (assessment: { rawTotal: number, isFirst: boolean }) => import('react').ReactNode }} props
 */
export function AssessmentForm({ target, lead = 'Escúchate si has grabado y puntúate de 0 a 5 en cada criterio, como un examinador.', onSaved, renderDone }) {
  const api = useApi();
  const notesId = useId();
  const [scores, setScores] = useState({});
  const [notes, setNotes] = useState('');
  const [tried, setTried] = useState(false);
  const [result, setResult] = useState(null);
  const complete = allScored(scores, SPEAKING_CRITERIA);

  const save = useRewardingMutation((payload) => api.createSpeakingAssessment(payload), {
    extraInvalidate: [qk.speaking.all, qk.tasks.all, qk.catalog, qk.examSessions.all],
    onSuccess: (data) => {
      setResult(data.assessment);
      onSaved?.(data);
    },
    onError: (error) => toast({ kind: 'error', title: 'No he podido guardar la autoevaluación', body: errorMessage(error), key: 'speaking-assess' }),
  });

  if (result) {
    return (
      <section className={styles.section} aria-labelledby="assess-title">
        <h2 id="assess-title" className="t-h3">
          Autoevaluación guardada
        </h2>
        <p className={styles.score}>
          <AnimatedNumber value={result.rawTotal} className="t-display" />
          <span className="t-lead">de 60 puntos</span>
        </p>
        {!result.isFirst && <p className={styles.note}>Es un repaso: da XP, pero no cuenta para tu precisión.</p>}
        {renderDone(result)}
      </section>
    );
  }
  return (
    <section className={styles.section} aria-labelledby="assess-title">
      <h2 id="assess-title" className="t-h3">
        Autoevaluación
      </h2>
      <p className={styles.lead}>{lead}</p>
      <div>
        {SPEAKING_CRITERIA.map((criterion) => (
          <RubricRow key={criterion.id} criterion={criterion} value={scores[criterion.id]} invalid={tried} onChange={(value) => setScores((prev) => ({ ...prev, [criterion.id]: value }))} />
        ))}
      </div>
      <label className={styles.notesLabel} htmlFor={notesId}>
        Notas para ti (opcional)
      </label>
      <textarea id={notesId} className={styles.notes} rows={3} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <div className={styles.actions}>
        <Button
          variant="primary"
          loading={save.isPending}
          onClick={() => {
            if (!complete) {
              setTried(true);
              return;
            }
            save.mutate({ ...target, scores, ...(notes.trim() ? { notes: notes.trim() } : {}) });
          }}
        >
          Guardar autoevaluación
        </Button>
        {complete && (
          <span className={styles.preview} aria-live="polite">
            Total: <b className="num">{speakingRaw(scores)}</b> de 60
          </span>
        )}
        {tried && !complete && (
          <p className={styles.error} role="alert">
            <Icon name="alert" size={16} /> Puntúa los cinco criterios
          </p>
        )}
      </div>
    </section>
  );
}
