import { useState } from 'react';
import { Link } from 'wouter';
import { Banner, Button, Dialog, EmptyState, Icon, Pill, Skeleton } from '../../design/index.js';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { navigate } from '../../lib/router/hashLocation.js';
import { toast } from '../../lib/toast/store.js';
import { formatClock, formatMinutes } from '../../lib/utils/format.js';
import { formatShortDate, dayKey } from '../../lib/utils/dates.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { qk } from '../../lib/query/keys.js';
import { useQueryClient } from '@tanstack/react-query';
import { useExamSession, useExamSessions, useExams } from './hooks.js';
import { paperLabel } from './logic.js';
import styles from './ExamsPage.module.css';

const MODES = [
  { value: 'exam', allowPause: false, title: 'Modo examen', text: 'Sin pausa, como el día real. Si cierras la ventana, el paper queda en pausa sin penalización.' },
  { value: 'practice', allowPause: true, title: 'Modo práctica', text: 'Con botón de pausa, para hacerlo en varios ratos o sin agobios.' },
];

/** Dialog to start a session: exam mode (default) or practice mode, with the total length. */
function StartDialog({ exam, onClose }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState('exam');
  const [busy, setBusy] = useState(false);
  const total = exam ? exam.papers.reduce((sum, p) => sum + p.minutes, 0) : 0;

  const start = async () => {
    setBusy(true);
    try {
      const data = await api.createExamSession({ examId: exam.id, allowPause: MODES.find((m) => m.value === mode).allowPause });
      queryClient.invalidateQueries({ queryKey: qk.exams.all });
      navigate(`/exams/session/${data.session.id}`);
    } catch (error) {
      toast({ kind: 'error', title: 'No he podido empezar el simulacro', body: errorMessage(error), key: 'exam-start' });
      setBusy(false);
    }
  };

  return (
    <Dialog open={Boolean(exam)} onClose={onClose} labelledBy="start-title" size="md">
      <h2 id="start-title" className="t-h3">
        Empezar {exam?.title}
      </h2>
      <p className="t-body">Cuatro papers seguidos y en orden. Duración total: {formatMinutes(total)}, sin contar los descansos entre papers.</p>
      <div role="radiogroup" aria-label="Modo del simulacro" className={styles.modes}>
        {MODES.map((m) => (
          <button key={m.value} type="button" role="radio" aria-checked={mode === m.value} className={styles.mode} data-autofocus={m.value === 'exam' || undefined} onClick={() => setMode(m.value)}>
            <span className={styles.radio} aria-hidden="true" />
            <span>
              <b>{m.title}</b>
              <small>{m.text}</small>
            </span>
          </button>
        ))}
      </div>
      <p className={styles.fine}>La nota final es una estimación: se calcula con las tablas de Cambridge, pero Writing y Speaking los puntúas tú.</p>
      <div className={styles.dialogActions}>
        <Button variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        <Button variant="primary" icon="stopwatch" loading={busy} onClick={start}>
          Empezar
        </Button>
      </div>
    </Dialog>
  );
}

/** "Reanudar: Listening, 31:10 restantes" from the in-progress session. */
function ResumeLine({ sessionId }) {
  const session = useExamSession(sessionId);
  const paper = session.data?.session.papers.find((p) => p.paper === session.data.session.currentPaper);
  if (!paper) return null;
  return (
    <span>
      {paperLabel(paper.paper)}, {formatClock(Math.round(paper.timer.remainingMs / 1000))} restantes
    </span>
  );
}

function ExamCard({ exam, onStart }) {
  return (
    <article className={styles.card} aria-labelledby={`exam-${exam.id}`}>
      <header className={styles.cardHead}>
        <div>
          <h2 id={`exam-${exam.id}`} className="t-h3">
            {exam.title}
          </h2>
          <p className={styles.best}>
            {exam.bestOverall != null ? (
              <>
                Mejor nota: <b className="num">{exam.bestOverall}</b> (estimación)
              </>
            ) : (
              'Mejor nota: —'
            )}
            {exam.completedCount > 0 && <span> · {exam.completedCount} {exam.completedCount === 1 ? 'intento completado' : 'intentos completados'}</span>}
          </p>
        </div>
        <div className={styles.actions}>
          {exam.inProgressSessionId != null ? (
            <Button variant="primary" icon="play" href={`/exams/session/${exam.inProgressSessionId}`}>
              Reanudar
            </Button>
          ) : (
            <Button variant={exam.completedCount > 0 ? 'secondary' : 'primary'} icon="stopwatch" onClick={() => onStart(exam)}>
              {exam.completedCount > 0 ? 'Repetir' : 'Empezar'}
            </Button>
          )}
        </div>
      </header>
      {exam.inProgressSessionId != null && (
        <p className={styles.resume}>
          <Icon name="clock" size={16} /> Reanudar: <ResumeLine sessionId={exam.inProgressSessionId} />
        </p>
      )}
      <ul className={styles.papers}>
        {exam.papers.map((p) => (
          <li key={p.paper}>
            <span lang="en">{paperLabel(p.paper)}</span>
            <b className="num">{p.minutes} min</b>
          </li>
        ))}
      </ul>
    </article>
  );
}

/** `/exams`: the mock exams, start (exam or practice mode), resume, and past results. */
export default function ExamsPage() {
  const exams = useExams();
  const history = useExamSessions({ status: 'completed' });
  const [starting, setStarting] = useState(null);
  const showSkeleton = useSkeletonGate(exams.isPending);
  const done = history.data?.items ?? [];

  return (
    <div className={styles.root}>
      <h1 className="t-h2">Simulacros</h1>
      <p className={`t-lead ${styles.lead}`}>Cuatro papers en orden y contra el reloj. Es lo más parecido al examen real que puedes practicar.</p>
      {exams.isError ? (
        <Banner kind="error" title="No he podido cargar los simulacros" action={<Button size="sm" onClick={() => exams.refetch()}>Reintentar</Button>}>
          {errorMessage(exams.error)}
        </Banner>
      ) : exams.data ? (
        exams.data.items.length === 0 ? (
          <EmptyState icon="stopwatch" title="Aún no hay simulacros" text="Cuando haya contenido, aparecerán aquí." />
        ) : (
          <div className={styles.list}>
            {exams.data.items.map((exam) => (
              <ExamCard key={exam.id} exam={exam} onStart={setStarting} />
            ))}
          </div>
        )
      ) : showSkeleton ? (
        <div className={styles.list} aria-hidden="true">
          <Skeleton height={160} />
          <Skeleton height={160} />
        </div>
      ) : null}

      {done.length > 0 && (
        <section aria-labelledby="history-title" className={styles.history}>
          <h2 id="history-title" className="t-h3">
            Resultados anteriores
          </h2>
          <ul>
            {done.map((s) => (
              <li key={s.id}>
                <Link href={`/exams/session/${s.id}/report`} className={styles.historyRow}>
                  <span>{formatShortDate(dayKey(new Date(s.finishedAt ?? s.startedAt)))}</span>
                  <span lang="es">{s.examId}</span>
                  {s.overall.scale != null ? (
                    <b className="num">
                      {s.overall.scale}
                      {s.overall.partial ? ' (parcial)' : ''}
                    </b>
                  ) : (
                    <Pill kind="progress">Por autoevaluar</Pill>
                  )}
                  <Icon name="chevron-right" size={20} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <StartDialog exam={starting} onClose={() => setStarting(null)} />
    </div>
  );
}
