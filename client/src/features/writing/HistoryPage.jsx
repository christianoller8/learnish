import { useMemo, useState } from 'react';
import { Link, useRoute } from 'wouter';
import { Banner, Button, EmptyState, Icon, Pill, Skeleton } from '../../design/index.js';
import { errorMessage } from '../../lib/api/errors.js';
import { dayKey, formatShortDate } from '../../lib/utils/dates.js';
import { plural } from '../../lib/utils/plural.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { useTask } from '../practice/hooks.js';
import { useTaskSubmissions } from './hooks.js';
import { historySummary, writingHistoryPoints } from './history.js';
import { ScoreTimeline } from './ScoreTimeline.jsx';
import styles from './HistoryPage.module.css';

/** `/writing/task/:taskId/history`: every delivery of a Writing task and how the score evolved (R6). */
export default function HistoryPage() {
  const [, route] = useRoute('/writing/task/:taskId/history');
  const taskId = route?.taskId ?? '';
  const submissions = useTaskSubmissions(taskId);
  const task = useTask(taskId);
  const showSkeleton = useSkeletonGate(submissions.isPending);
  const [asTable, setAsTable] = useState(false);
  const points = useMemo(() => writingHistoryPoints(submissions.data?.items), [submissions.data]);
  const title = task.data?.task?.title;

  let body;
  if (submissions.isError) {
    body = (
      <Banner kind="error" title="No he podido cargar el historial" action={<Button size="sm" onClick={() => submissions.refetch()}>Reintentar</Button>}>
        {errorMessage(submissions.error)}
      </Banner>
    );
  } else if (!submissions.data) {
    body = showSkeleton ? <Skeleton height={260} /> : null;
  } else if (points.length === 0) {
    body = (
      <EmptyState
        icon="pen-line"
        title="Aún no has entregado esta tarea"
        text="Cuando entregues tu texto, aquí verás cómo evoluciona tu nota."
        action={<Button variant="primary" href={`/writing/task/${taskId}`}>Escribirla</Button>}
      />
    );
  } else {
    body = (
      <>
        <section className={styles.section} aria-labelledby="evolution-title">
          <div className={styles.sectionHead}>
            <h2 id="evolution-title" className="t-h3">
              Evolución de la nota
            </h2>
            <Button variant="ghost" size="sm" icon={asTable ? 'chart' : 'list-checks'} aria-pressed={asTable} onClick={() => setAsTable((value) => !value)}>
              {asTable ? 'Ver gráfica' : 'Ver como tabla'}
            </Button>
          </div>
          <p className={styles.summary}>{historySummary(points)}</p>
          <ScoreTimeline points={points} asTable={asTable} />
        </section>

        <section className={styles.section} aria-labelledby="entries-title">
          <h2 id="entries-title" className="t-h3">
            {plural(points.length, 'entrega', 'entregas')}
          </h2>
          <ul className={styles.list}>
            {[...points].reverse().map((p) => (
              <li key={p.id}>
                <Link href={`/writing/submission/${p.id}`} className={styles.row}>
                  <span className={styles.when}>{formatShortDate(dayKey(new Date(p.submittedAt)))}</span>
                  <span className={styles.words}>{plural(p.wordCount, 'palabra', 'palabras')}</span>
                  <span className={styles.pills}>
                    {p.self != null ? <Pill kind="done">{p.self} de 20</Pill> : <Pill kind="progress">Por autoevaluar</Pill>}
                    {p.ai != null && <Pill kind="new">IA {p.ai} de 20</Pill>}
                  </span>
                  <Icon name="chevron-right" size={20} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </>
    );
  }

  return (
    <div className={styles.root}>
      <Link href="/writing" className={styles.back}>
        <Icon name="arrow-left" size={16} /> Writing
      </Link>
      <h1 className="t-h2">Historial</h1>
      {title && (
        <p className={styles.task} lang="en">
          {title}
        </p>
      )}
      {body}
      <div className={styles.actions}>
        <Button variant="secondary" href="/writing">
          Volver a Writing
        </Button>
        <Button variant="ghost" icon="repeat" href={`/writing/task/${taskId}`}>
          Escribirlo de nuevo
        </Button>
      </div>
    </div>
  );
}
