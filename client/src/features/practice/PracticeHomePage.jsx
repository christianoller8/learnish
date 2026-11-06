import { motion } from 'motion/react';
import { useMemo } from 'react';
import { useReduced } from './useReduced.js';
import { errorMessage } from '../../lib/api/errors.js';
import { staggerDelay, ease } from '../../lib/motion.js';
import { useQueryParams } from '../../lib/router/useQueryParams.js';
import { Banner, Button, ComponentChip, Skeleton, Slot, Sticker, Tabs, tabId, tabPanelId } from '../../design/index.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { useAlbum, useCatalog, useTaskList } from './hooks.js';
import { PAPER_LABEL, PAPER_ORDER, estimatedMinutes, nextTask, routeForTask, stickerFor, typeLabel } from './taskMeta.js';
import styles from './PracticeHomePage.module.css';

const ID_BASE = 'practice-paper';
const MotionSection = motion.section;

/** One "album page": a task type with its numbered stickers and slots. */
export function TypeSection({ type, info, tasks, albumPage, index, reduced }) {
  const label = typeLabel(type);
  const done = info.completedTasks;
  const next = nextTask(tasks);
  const nextSticker = next ? stickerFor(albumPage, next.id) : null;
  const delay = staggerDelay(index, reduced);

  return (
    <MotionSection
      className={styles.page}
      aria-labelledby={`type-${type}`}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26, ease: ease.out, delay }}
    >
      <header className={styles.pageHead}>
        <div className={styles.pageTitle}>
          <h2 id={`type-${type}`} className="t-h3">
            <span className={styles.part}>{label.part}</span>
            <span lang="en">{label.name}</span>
          </h2>
          <ComponentChip component={info.component} />
          <span className={styles.count}>
            {done} de {info.taskCount}
          </span>
          {info.accuracy != null && <span className={styles.count}>{Math.round(info.accuracy * 100)} % de acierto</span>}
        </div>
        <div className={styles.pageActions}>
          <span className={styles.minutes}>~{estimatedMinutes(type)} min por tarea</span>
          {next && (
            <Button variant="secondary" size="sm" href={routeForTask(type, next.id)} iconAfter="arrow-right">
              {nextSticker ? `Empezar ${String(nextSticker.number).padStart(3, '0')}` : 'Empezar'}
            </Button>
          )}
          <Button variant="ghost" size="sm" href={`/practice/type/${type}`}>
            Ver todas
          </Button>
        </div>
      </header>
      <p className={styles.description}>{info.descriptionEs}</p>
      <ul className={styles.grid}>
        {tasks.map((task) => {
          const sticker = stickerFor(albumPage, task.id);
          const obtained = sticker?.obtainedAt != null;
          const href = routeForTask(type, task.id);
          return (
            <li key={task.id}>
              {obtained ? (
                <Sticker
                  component={sticker.component}
                  number={sticker.number}
                  title={task.title}
                  titleLang="en"
                  meta={label.part}
                  score={sticker.score}
                  maxScore={sticker.maxScore}
                  isNew={sticker.isNew}
                  href={href}
                />
              ) : (
                <Slot number={sticker?.number} href={href} ariaLabel={`Cromo ${sticker?.number ?? ''}, por conseguir: ${task.title}`}>
                  <span className={styles.slotTitle} lang="en">
                    {task.title}
                  </span>
                </Slot>
              )}
            </li>
          );
        })}
      </ul>
    </MotionSection>
  );
}

/** `/practice?paper=rue|listening|writing|speaking`: the album of practice tasks, by paper and part. */
export default function PracticeHomePage() {
  const [params, setParams] = useQueryParams();
  const paper = PAPER_ORDER.includes(params.get('paper') ?? '') ? /** @type {string} */ (params.get('paper')) : 'rue';
  const reduced = useReduced();
  const catalog = useCatalog();
  const tasks = useTaskList({ paper });
  const album = useAlbum();
  const loading = catalog.isPending || tasks.isPending;
  const showSkeleton = useSkeletonGate(loading);

  const tabs = useMemo(
    () =>
      PAPER_ORDER.map((id) => {
        const types = catalog.data?.papers.find((p) => p.paper === id)?.types ?? [];
        return { value: id, label: PAPER_LABEL[id], count: types.reduce((sum, t) => sum + t.completedTasks, 0) || undefined };
      }),
    [catalog.data],
  );
  const paperInfo = catalog.data?.papers.find((p) => p.paper === paper);
  const error = catalog.error ?? tasks.error;

  return (
    <div className={styles.root}>
      <h1 className="t-h2">Práctica</h1>
      <p className={`t-lead ${styles.lead}`}>Cada parte del examen es una página del álbum. Termina una tarea y su cromo se pega en su hueco.</p>
      <Tabs label="Paper" value={paper} onChange={(value) => setParams({ paper: value })} items={tabs} idBase={ID_BASE} className={styles.tabs} />

      {paper === 'rue' && (
        <p className={styles.generatedLink}>
          <Button variant="ghost" size="sm" icon="sparkles" href="/practice/generated">
            Ejercicios generados por IA
          </Button>
        </p>
      )}

      <div role="tabpanel" id={tabPanelId(ID_BASE, paper)} aria-labelledby={tabId(ID_BASE, paper)} className={styles.panel}>
        {error ? (
          <Banner
            kind="error"
            title="No he podido cargar la práctica"
            action={
              <Button size="sm" onClick={() => { catalog.refetch(); tasks.refetch(); }}>
                Reintentar
              </Button>
            }
          >
            {errorMessage(error)}
          </Banner>
        ) : paperInfo && tasks.data ? (
          paperInfo.types.map((info, index) => (
            <TypeSection
              key={`${paper}-${info.type}`}
              type={info.type}
              info={info}
              tasks={tasks.data.items.filter((t) => t.type === info.type)}
              albumPage={album.data?.pages.find((p) => p.id === info.type)}
              index={index}
              reduced={reduced}
            />
          ))
        ) : showSkeleton ? (
          <div className={styles.skeletons} aria-hidden="true">
            <Skeleton height={28} width="40%" />
            <div className={styles.skeletonRow}>
              <Skeleton shape="sticker" />
              <Skeleton shape="sticker" />
              <Skeleton shape="sticker" />
            </div>
          </div>
        ) : null}
        {paperInfo && !paperInfo.types.length && <p className={styles.description}>No hay tareas de {PAPER_LABEL[paper]} todavía.</p>}
      </div>
    </div>
  );
}
