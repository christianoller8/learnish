import { Link, useRoute } from 'wouter';
import { Banner, Button, ComponentChip, EmptyState, Icon, Pill, Skeleton } from '../../design/index.js';
import { errorMessage } from '../../lib/api/errors.js';
import { plural } from '../../lib/utils/plural.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { useAlbum, useCatalog, useTaskList } from './hooks.js';
import { estimatedMinutes, paperOfType, routeForTask, stickerFor, typeLabel } from './taskMeta.js';
import styles from './TypePage.module.css';

const STATUS_LABEL = { new: 'Nueva', started: 'En curso', completed: 'Completada' };

function StatusDot({ status }) {
  return (
    <span className={`${styles.dot} ${styles[`dot_${status}`] ?? ''}`} aria-hidden="true">
      {status === 'completed' ? <Icon name="check" size={16} /> : null}
    </span>
  );
}

/** `/practice/type/:type`: every practice task of one type, with status, best score and album number. */
export default function TypePage() {
  const [, params] = useRoute('/practice/type/:type');
  const type = params?.type ?? '';
  const label = typeLabel(type);
  const paper = paperOfType(type);
  const tasks = useTaskList({ type });
  const catalog = useCatalog();
  const album = useAlbum();
  const info = catalog.data?.papers.flatMap((p) => p.types).find((t) => t.type === type);
  const albumPage = album.data?.pages.find((p) => p.id === type);
  const showSkeleton = useSkeletonGate(tasks.isPending);

  return (
    <div className={styles.root}>
      <Link href={`/practice?paper=${paper}`} className={styles.back}>
        <Icon name="arrow-left" size={16} /> Práctica
      </Link>
      <h1 className="t-h2">
        <span className={styles.part}>{label.part}</span> <span lang="en">{label.name}</span>
      </h1>
      <div className={styles.meta}>
        {info && <ComponentChip component={info.component} />}
        {info && (
          <span>
            {info.completedTasks} de {info.taskCount} completadas
          </span>
        )}
        <span>~{estimatedMinutes(type)} min por tarea</span>
      </div>
      {info && <p className={`t-lead ${styles.lead}`}>{info.descriptionEs}</p>}

      {tasks.isError ? (
        <Banner kind="error" title="No he podido cargar las tareas" action={<Button size="sm" onClick={() => tasks.refetch()}>Reintentar</Button>}>
          {errorMessage(tasks.error)}
        </Banner>
      ) : tasks.data ? (
        tasks.data.items.length === 0 ? (
          <EmptyState icon="pencil" title="Aún no hay tareas de este tipo" text="Cuando haya contenido, aparecerá aquí." />
        ) : (
          <ul className={styles.list}>
            {tasks.data.items.map((task) => {
              const sticker = stickerFor(albumPage, task.id);
              const href = routeForTask(type, task.id);
              return (
                <li key={task.id}>
                  <Link href={href} className={styles.row}>
                    <StatusDot status={task.status} />
                    <span className={styles.rowMain}>
                      <span className={styles.rowTitle} lang="en">
                        {task.title}
                      </span>
                      <span className={styles.rowSub}>
                        {sticker && <span className="num">Cromo {String(sticker.number).padStart(3, '0')}</span>}
                        <span>{plural(task.questionCount, 'pregunta', 'preguntas')}</span>
                        <span className={styles.difficulty} role="img" aria-label={`Dificultad ${task.difficulty} de 3`}>
                          {[1, 2, 3].map((d) => (
                            <i key={d} className={d <= task.difficulty ? styles.on : undefined} />
                          ))}
                        </span>
                        {task.tags.slice(0, 3).map((tag) => (
                          <span key={tag} className={styles.tag}>
                            {tag}
                          </span>
                        ))}
                      </span>
                    </span>
                    <span className={styles.rowEnd}>
                      {task.bestScore != null ? (
                        <b className={styles.score}>
                          {task.bestScore}
                          <small>/{task.maxScore}</small>
                        </b>
                      ) : (
                        <Pill kind={task.status === 'started' ? 'progress' : 'new'}>{STATUS_LABEL[task.status]}</Pill>
                      )}
                      <span className={styles.minutes}>{estimatedMinutes(type)} min</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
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
