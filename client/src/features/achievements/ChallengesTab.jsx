import { Icon } from '../../design/icons/Icon.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { Card } from '../../design/ui/Card.jsx';
import { Banner, EmptyState, Skeleton } from '../../design/ui/Feedback.jsx';
import { XpTag } from '../../design/ui/Tags.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { cx } from '../../lib/utils/cx.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { ChallengeRow } from '../dashboard/ChallengesCard.jsx';
import { daysLeftText } from '../dashboard/weekly.js';
import { historySummary, historyView, weekRangeLabel } from './challengesUtils.js';
import { useChallengeHistory, useWeekChallenges } from './queries.js';
import styles from './ChallengesTab.module.css';

const HISTORY_WEEKS = 8;

function ThisWeek() {
  const query = useWeekChallenges();
  const showSkeleton = useSkeletonGate(query.isPending);
  const data = query.data;
  return (
    <section aria-labelledby="week-challenges-title">
      <div className={styles.head}>
        <h2 className="t-h3" id="week-challenges-title">
          Retos de la semana
        </h2>
        {data ? <small>{daysLeftText(data.daysLeft)}</small> : null}
      </div>
      {data ? <p className={styles.range}>{weekRangeLabel(data.weekStart)}</p> : null}
      {query.isError ? (
        <Banner
          kind="error"
          title="No he podido cargar los retos"
          action={
            <Button size="sm" onClick={() => query.refetch()}>
              Reintentar
            </Button>
          }
        >
          {errorMessage(query.error)}
        </Banner>
      ) : !data ? (
        showSkeleton ? (
          <div className={styles.skeletons} aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={62} />
            ))}
          </div>
        ) : null
      ) : (
        <Card variant="well" className={styles.card}>
          <ul className={styles.list} aria-label="Retos de esta semana">
            {data.items.map((challenge, i) => (
              <ChallengeRow key={challenge.slot} challenge={challenge} index={i} />
            ))}
          </ul>
        </Card>
      )}
      <p className={styles.help}>Cada semana, de lunes a domingo, salen tres retos nuevos. Cada uno que superas da XP una sola vez.</p>
    </section>
  );
}

function History() {
  const query = useChallengeHistory(HISTORY_WEEKS);
  const showSkeleton = useSkeletonGate(query.isPending);
  const items = query.data?.items;
  const rows = items ? historyView(items) : [];
  const summary = items ? historySummary(items) : null;
  return (
    <section aria-labelledby="history-title">
      <div className={styles.head}>
        <h2 className="t-h3" id="history-title">
          Semanas anteriores
        </h2>
      </div>
      {query.isError ? (
        <Banner kind="error" title="No he podido cargar el historial">
          {errorMessage(query.error)}
        </Banner>
      ) : !items ? (
        showSkeleton ? (
          <div className={styles.skeletons} aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={44} />
            ))}
          </div>
        ) : null
      ) : rows.length === 0 ? (
        <EmptyState icon="trophy" title="Aún no hay semanas terminadas" text="Cuando termine esta semana, aquí verás cuántos retos has superado." />
      ) : (
        <>
          {summary ? <p className={styles.summary}>{summary.text}</p> : null}
          <ol className={styles.history} aria-label="Historial de retos">
            {rows.map((week, i) => (
              <li key={week.key} className={cx(styles.week, week.perfect && styles.perfect)} style={{ '--i': i }}>
                <span className={styles.weekLabel}>
                  {week.label}
                  {week.perfect ? (
                    <>
                      <Icon name="trophy" size={16} />
                      <span className="sr-only"> (los tres retos)</span>
                    </>
                  ) : null}
                </span>
                <span className={styles.dots} aria-hidden="true">
                  {week.dots.map((done, j) => (
                    <i key={j} className={cx(styles.dot, done && styles.dotDone)}>
                      {done ? <Icon name="check" size={12} /> : null}
                    </i>
                  ))}
                </span>
                <span className={styles.count}>
                  {week.countText}
                  <span className="sr-only"> retos superados</span>
                </span>
                <XpTag amount={week.xp} muted={week.xp === 0} />
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

/** Logros → Retos: this week's three challenges and the history of the last weeks. */
export function ChallengesTab() {
  return (
    <div className={styles.layout}>
      <ThisWeek />
      <History />
    </div>
  );
}
