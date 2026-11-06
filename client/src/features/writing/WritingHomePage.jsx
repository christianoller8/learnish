import { Link } from 'wouter';
import { Banner, Button, ComponentChip, EmptyState, Icon, Pill, Skeleton } from '../../design/index.js';
import { errorMessage } from '../../lib/api/errors.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { useAlbum } from '../practice/hooks.js';
import { estimatedMinutes } from '../practice/taskMeta.js';
import { useAllSubmissions, useWritingTasks } from './hooks.js';
import styles from './WritingHomePage.module.css';

const GENRE_LABEL = { essay: 'Essay', article: 'Article', email: 'Email', letter: 'Letter', report: 'Report', review: 'Review' };

function Row({ task, number, deliveries }) {
  return (
    <li className={styles.row}>
      <Link href={`/writing/task/${task.id}`} className={styles.link}>
        <span className={styles.main}>
          <span className={styles.title} lang="en">
            {task.title}
          </span>
          <span className={styles.sub}>
            <span lang="en">{GENRE_LABEL[task.genre] ?? task.genre}</span>
            {number != null && <span className="num">Cromo {String(number).padStart(3, '0')}</span>}
            <span>~{estimatedMinutes(`writing.p${task.part}`)} min</span>
          </span>
        </span>
        <span className={styles.end}>
          {task.bestSelfTotal != null && (
            <b className={styles.score}>
              {task.bestSelfTotal}
              <small>/20</small>
            </b>
          )}
          {task.status === 'submitted' ? <Pill kind="done">Entregada</Pill> : task.status === 'draft' ? <Pill kind="progress">Borrador</Pill> : <Pill kind="new">Nueva</Pill>}
          <Icon name="chevron-right" size={20} />
        </span>
      </Link>
      {task.status === 'submitted' && task.lastSubmissionId != null && (
        <Button variant="ghost" size="sm" href={`/writing/submission/${task.lastSubmissionId}`} className={styles.secondary}>
          Ver mi entrega
        </Button>
      )}
      {deliveries > 0 && (
        <Button variant="ghost" size="sm" href={`/writing/task/${task.id}/history`} className={styles.secondary}>
          Historial ({deliveries})
        </Button>
      )}
    </li>
  );
}

/** `/writing`: the Writing tasks, Part 1 (essay) and Part 2 (article, email, letter, report, review). */
export default function WritingHomePage() {
  const tasks = useWritingTasks();
  const album = useAlbum();
  const all = useAllSubmissions();
  const deliveriesOf = (taskId) => (all.data?.items ?? []).filter((s) => s.taskId === taskId && s.status === 'submitted' && s.examSessionId == null).length;
  const showSkeleton = useSkeletonGate(tasks.isPending);
  const numberOf = (taskId) => album.data?.pages.flatMap((p) => p.stickers).find((s) => s.taskId === taskId)?.number ?? null;
  const items = tasks.data?.items ?? [];
  const parts = [
    { part: 1, title: 'Part 1', name: 'Essay', lead: 'Un ensayo obligatorio con dos ideas dadas y una tuya.' },
    { part: 2, title: 'Part 2', name: 'Article, email, letter, report or review', lead: 'El género depende de la tarea: fíjate en el lector y en el registro.' },
  ];

  return (
    <div className={styles.root}>
      <h1 className="t-h2">Writing</h1>
      <p className={`t-lead ${styles.lead}`}>140–190 palabras, cuatro criterios y un modelo para comparar. Tu borrador se guarda solo.</p>
      <div className={styles.chips}>
        <ComponentChip component="writing" />
      </div>
      {tasks.isError ? (
        <Banner kind="error" title="No he podido cargar Writing" action={<Button size="sm" onClick={() => tasks.refetch()}>Reintentar</Button>}>
          {errorMessage(tasks.error)}
        </Banner>
      ) : tasks.data ? (
        items.length === 0 ? (
          <EmptyState icon="pen-line" title="Aún no hay tareas de Writing" text="Cuando haya contenido, aparecerá aquí." />
        ) : (
          parts.map(({ part, title, name, lead }) => {
            const list = items.filter((t) => t.part === part);
            if (!list.length) return null;
            return (
              <section key={part} aria-labelledby={`part-${part}`} className={styles.section}>
                <div className={styles.head}>
                  <h2 id={`part-${part}`} className="t-h3">
                    <span className={styles.part}>{title}</span> <span lang="en">{name}</span>
                  </h2>
                  <span className={styles.count}>
                    {list.filter((t) => t.status === 'submitted').length} de {list.length}
                  </span>
                </div>
                <p className={styles.sectionLead}>{lead}</p>
                <ul className={styles.list}>
                  {list.map((task) => (
                    <Row key={task.id} task={task} number={numberOf(task.id)} deliveries={deliveriesOf(task.id)} />
                  ))}
                </ul>
              </section>
            );
          })
        )
      ) : showSkeleton ? (
        <div className={styles.skeletons} aria-hidden="true">
          <Skeleton height={64} />
          <Skeleton height={64} />
          <Skeleton height={64} />
        </div>
      ) : null}
    </div>
  );
}
