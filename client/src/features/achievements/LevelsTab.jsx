import { Icon } from '../../design/icons/Icon.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { Banner, EmptyState, Skeleton } from '../../design/ui/Feedback.jsx';
import { Progress } from '../../design/ui/Progress.jsx';
import { Disc, XpTag } from '../../design/ui/Tags.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { useGamification } from '../../lib/query/hooks.js';
import { cx } from '../../lib/utils/cx.js';
import { dayKey, formatShortDate } from '../../lib/utils/dates.js';
import { formatNumber } from '../../lib/utils/format.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { useXpEvents } from './queries.js';
import styles from './LevelsTab.module.css';

const timeFmt = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });

function Ladder({ data }) {
  const { level, levels } = data;
  return (
    <ol className={styles.ladder} aria-label="Niveles">
      {levels.map((l, i) => {
        const reached = l.level < level.level;
        const current = l.level === level.level;
        return (
          <li key={l.level} className={cx(styles.step, reached && styles.reached, current && styles.current)} aria-current={current ? 'step' : undefined} style={{ '--i': Math.min(i, 10) }}>
            <Disc tone={current || reached ? 'ink' : 'outline'}>{l.level}</Disc>
            <span className={styles.stepBody}>
              <span className={styles.stepTitle}>
                {l.title}
                {reached ? <Icon name="check" size={16} className={styles.tick} /> : null}
                {current ? <span className={styles.here}>Estás aquí</span> : null}
              </span>
              <span className={styles.stepXp}>{formatNumber(l.xpToReach)} XP</span>
              {current && !level.isMax ? (
                <span className={styles.stepBar}>
                  <Progress variant="xp" value={level.progress} label="Progreso del nivel actual" valueText={`${level.xpIntoLevel} de ${level.xpForNextLevel} XP`} />
                  <small>
                    {formatNumber(level.xpIntoLevel)} de {formatNumber(level.xpForNextLevel)} XP
                  </small>
                </span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Movements() {
  const query = useXpEvents(15);
  const showSkeleton = useSkeletonGate(query.isPending);
  if (query.isError) {
    return (
      <Banner
        kind="error"
        title="No he podido cargar los movimientos"
        action={
          <Button size="sm" onClick={() => query.refetch()}>
            Reintentar
          </Button>
        }
      >
        {errorMessage(query.error)}
      </Banner>
    );
  }
  if (!query.data) {
    return showSkeleton ? (
      <div className={styles.skeletons} aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={44} />
        ))}
      </div>
    ) : null;
  }
  if (query.data.items.length === 0) {
    return <EmptyState icon="star" title="Aún no hay movimientos" text="Termina tu primera tarea y aquí verás de dónde viene tu XP." />;
  }
  return (
    <ul className={styles.events}>
      {query.data.items.map((e) => {
        const when = new Date(e.occurredAt);
        return (
          <li key={e.id}>
            <span className={styles.eventText}>
              <span>{e.labelEs}</span>
              <small>
                {formatShortDate(dayKey(when))}, {timeFmt.format(when)}
              </small>
            </span>
            <XpTag amount={e.amount} />
          </li>
        );
      })}
    </ul>
  );
}

/** Levels tab: the 1 to 20 ladder (current highlighted, XP to the next one) and the latest XP movements. */
export function LevelsTab() {
  const query = useGamification();
  const showSkeleton = useSkeletonGate(query.isPending);
  if (query.isError) {
    return (
      <Banner
        kind="error"
        title="No he podido cargar los niveles"
        action={
          <Button size="sm" onClick={() => query.refetch()}>
            Reintentar
          </Button>
        }
      >
        {errorMessage(query.error)}
      </Banner>
    );
  }
  if (!query.data) {
    return showSkeleton ? <Skeleton height={400} /> : null;
  }
  return (
    <div className={styles.layout}>
      <section aria-labelledby="ladder-title">
        <h2 className="t-h3" id="ladder-title">
          Escalera de niveles
        </h2>
        <Ladder data={query.data} />
      </section>
      <section aria-labelledby="events-title" className={styles.side}>
        <h2 className="t-h3" id="events-title">
          Últimos movimientos de XP
        </h2>
        <Movements />
      </section>
    </div>
  );
}
