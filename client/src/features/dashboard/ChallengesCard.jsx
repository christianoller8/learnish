import { Icon } from '../../design/icons/Icon.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { Card, SectionHead } from '../../design/ui/Card.jsx';
import { Banner, Skeleton } from '../../design/ui/Feedback.jsx';
import { Progress } from '../../design/ui/Progress.jsx';
import { XpTag } from '../../design/ui/Tags.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { cx } from '../../lib/utils/cx.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { TOUR_TARGETS, tourAttr } from '../../lib/tour/targets.js';
import { useWeekChallenges } from '../achievements/queries.js';
import { challengeView, daysLeftText } from './weekly.js';
import styles from './ChallengesCard.module.css';

/**
 * One challenge row: state icon, title, bar, "25 de 60" and its XP. A finished one gets a check and a muted tag, so
 * the state never depends on colour alone. Shared by Inicio and Logros.
 * @param {{ challenge: import('../../lib/api/types.js').WeeklyChallenge, index?: number }} props
 */
export function ChallengeRow({ challenge, index = 0 }) {
  const view = challengeView(challenge);
  return (
    <li className={cx(styles.row, view.done && styles.done)} style={{ '--i': index }}>
      <span className={styles.state} aria-hidden="true">
        <Icon name={view.done ? 'check' : 'target'} size={16} />
      </span>
      <div className={styles.body}>
        <p className={styles.title}>
          {challenge.titleEs}
          {view.done ? <span className="sr-only"> (superado)</span> : null}
        </p>
        <div className={styles.meter}>
          <Progress
            id={`challenge-${challenge.weekStart}-${challenge.slot}`}
            variant="xp"
            height={8}
            value={view.ratio}
            label={challenge.titleEs}
            valueText={view.progressText}
            className={styles.bar}
          />
          <span className={cx(styles.count, 'num')}>{view.progressText}</span>
        </div>
      </div>
      <XpTag amount={challenge.xp} muted={view.done} />
    </li>
  );
}

/**
 * "Retos de la semana" on Inicio: the three rule-based challenges, with days left (MEJORAS R20).
 */
export function ChallengesCard() {
  const query = useWeekChallenges();
  const showSkeleton = useSkeletonGate(query.isPending);
  const data = query.data;

  return (
    <section aria-labelledby="challenges-title" className={styles.section} {...tourAttr(TOUR_TARGETS.homeChallenges)}>
      <SectionHead title="Retos de la semana" id="challenges-title" meta={data ? <small>{daysLeftText(data.daysLeft)}</small> : null} />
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
        <Card variant="well" as="div" className={styles.card}>
          <ul className={styles.list} aria-label="Retos de la semana">
            {data.items.map((challenge, i) => (
              <ChallengeRow key={challenge.slot} challenge={challenge} index={i} />
            ))}
          </ul>
          <Button variant="ghost" size="sm" href="/achievements?tab=challenges" className={styles.more}>
            Ver todos los retos
          </Button>
        </Card>
      )}
    </section>
  );
}
