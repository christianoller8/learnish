import { useQuery } from '@tanstack/react-query';
import { Link } from 'wouter';
import { Banner, Button, ComponentChip, EmptyState, Icon, Pill, Skeleton } from '../../design/index.js';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { qk } from '../../lib/query/keys.js';
import { formatShortDate, dayKey } from '../../lib/utils/dates.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { estimatedMinutes } from '../practice/taskMeta.js';
import { partTitle } from './phases.js';
import styles from '../writing/WritingHomePage.module.css';

const PART_LEAD = {
  1: 'El examinador te hace preguntas personales. Respuestas cortas y naturales.',
  2: 'Compara dos escenas y responde a una pregunta durante un minuto.',
  3: 'Conversa con tu compañero sobre una pregunta y llegad a una decisión.',
  4: 'Preguntas de debate sobre el tema de la parte anterior.',
};

/** `/speaking`: Speaking tasks by part with their status. */
export default function SpeakingHomePage() {
  const api = useApi();
  const tasks = useQuery({ queryKey: qk.speaking.tasks, queryFn: ({ signal }) => api.listSpeakingTasks({ signal }) });
  const showSkeleton = useSkeletonGate(tasks.isPending);
  const items = tasks.data?.items ?? [];

  return (
    <div className={styles.root}>
      <h1 className="t-h2">Speaking</h1>
      <p className={`t-lead ${styles.lead}`}>Cuatro partes, con el examinador por voz, cuentas atrás del examen y tu grabación para escucharte después.</p>
      <div className={styles.chips}>
        <ComponentChip component="speaking" />
      </div>
      {tasks.isError ? (
        <Banner kind="error" title="No he podido cargar Speaking" action={<Button size="sm" onClick={() => tasks.refetch()}>Reintentar</Button>}>
          {errorMessage(tasks.error)}
        </Banner>
      ) : tasks.data ? (
        items.length === 0 ? (
          <EmptyState icon="mic" title="Aún no hay tareas de Speaking" text="Cuando haya contenido, aparecerá aquí." />
        ) : (
          [1, 2, 3, 4].map((part) => {
            const list = items.filter((t) => t.part === part);
            if (!list.length) return null;
            return (
              <section key={part} aria-labelledby={`part-${part}`} className={styles.section}>
                <div className={styles.head}>
                  <h2 id={`part-${part}`} className="t-h3">
                    <span className={styles.part}>Part {part}</span> <span lang="en">{partTitle(`speaking.p${part}`)}</span>
                  </h2>
                  <span className={styles.count}>
                    {list.filter((t) => t.status === 'done').length} de {list.length}
                  </span>
                </div>
                <p className={styles.sectionLead}>{PART_LEAD[part]}</p>
                <ul className={styles.list}>
                  {list.map((task) => (
                    <li key={task.id} className={styles.row}>
                      <Link href={`/speaking/task/${task.id}`} className={styles.link}>
                        <span className={styles.main}>
                          <span className={styles.title} lang="en">
                            {task.title}
                          </span>
                          <span className={styles.sub}>
                            <span>~{estimatedMinutes(`speaking.p${part}`)} min</span>
                            {task.lastAssessedAt && <span>Autoevaluada el {formatShortDate(dayKey(new Date(task.lastAssessedAt)))}</span>}
                          </span>
                        </span>
                        <span className={styles.end}>
                          {task.status === 'done' ? <Pill kind="done">Hecha</Pill> : <Pill kind="new">Nueva</Pill>}
                          <Icon name="chevron-right" size={20} />
                        </span>
                      </Link>
                    </li>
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
        </div>
      ) : null}
    </div>
  );
}
