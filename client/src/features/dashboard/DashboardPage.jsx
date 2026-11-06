import { SectionHead } from '../../design/ui/Card.jsx';
import { Banner, EmptyState, Skeleton } from '../../design/ui/Feedback.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { useGamification, useProfile } from '../../lib/query/hooks.js';
import { TOUR_TARGETS, tourAttr } from '../../lib/tour/targets.js';
import { cx } from '../../lib/utils/cx.js';
import { dayKey } from '../../lib/utils/dates.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { useAlbum } from '../achievements/queries.js';
import { useReviewSummary, useTodayPlan } from '../plan/queries.js';
import { firstPending } from '../plan/planUtils.js';
import { useProgressHistory, useProgressSummary } from '../progress/queries.js';
import { ActivityChart } from './ActivityChart.jsx';
import { AlbumStrip } from './AlbumStrip.jsx';
import { GoalCard } from './GoalCard.jsx';
import { Hero } from './Hero.jsx';
import { PlanSection } from './PlanSection.jsx';
import { ReadinessChip } from './ReadinessChip.jsx';
import { ChallengesCard } from './ChallengesCard.jsx';
import { WeeklySummaryCard } from './WeeklySummaryCard.jsx';
import { Skills } from './Skills.jsx';
import { WeakSpot } from './WeakSpot.jsx';
import styles from './DashboardPage.module.css';

const ACTIVITY_DAYS = 14;

function ActivitySection({ goalXp, today }) {
  const history = useProgressHistory(ACTIVITY_DAYS);
  const showSkeleton = useSkeletonGate(history.isPending);
  const days = history.data?.days ?? [];
  const hasData = days.some((d) => d.xp > 0);
  return (
    <section aria-labelledby="act-title" className={styles.activity}>
      <SectionHead title="Actividad" id="act-title" meta={<small>XP por día, últimos {ACTIVITY_DAYS} días</small>} />
      {history.isError ? (
        <Banner
          kind="error"
          title="No he podido cargar tu actividad"
          action={
            <Button size="sm" onClick={() => history.refetch()}>
              Reintentar
            </Button>
          }
        >
          {errorMessage(history.error)}
        </Banner>
      ) : !history.data ? (
        showSkeleton ? <Skeleton height={196} className={styles.chartSkeleton} /> : null
      ) : !hasData ? (
        <EmptyState icon="chart" title="Aún no hay actividad" text="Termina tu primera tarea y aquí verás cuánto estudias cada día." />
      ) : (
        <ActivityChart days={days} goalXp={goalXp} today={today} />
      )}
    </section>
  );
}

/** `/`: Inicio. Every block owns its query, so one failing block never blanks the page. */
export default function DashboardPage() {
  const profile = useProfile();
  const plan = useTodayPlan();
  const album = useAlbum();
  const review = useReviewSummary();
  const summary = useProgressSummary(30);
  const gamification = useGamification();

  const today = plan.data?.date ?? dayKey();
  const goalXp = gamification.data?.dailyGoal.goalXp ?? profile.data?.dailyGoalXp ?? 50;
  const next = firstPending(plan.data?.items);

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        {profile.isError || plan.isError ? (
          <Banner
            kind="error"
            title="No he podido cargar tu Inicio"
            action={
              <Button
                size="sm"
                onClick={() => {
                  profile.refetch();
                  plan.refetch();
                }}
              >
                Reintentar
              </Button>
            }
          >
            {errorMessage(profile.error ?? plan.error)}
          </Banner>
        ) : (
          <Hero profile={profile.data} plan={plan.data} errorsDue={review.data?.errors.due ?? 0} loading={profile.isPending || plan.isPending} />
        )}
        <div className={styles.side}>
          <GoalCard today={today} />
          <ReadinessChip />
        </div>
      </div>

      <div className={styles.grid}>
        <div className={cx(styles.col12, styles.weekly)}>
          <WeeklySummaryCard />
        </div>
        <div className={styles.col8} {...tourAttr(TOUR_TARGETS.homePlan)}>
          <PlanSection query={plan} album={album.data} />
        </div>
        <div className={styles.col4}>
          <div className={styles.stack}>
            <AlbumStrip album={album} plan={plan.data} />
            <ChallengesCard />
          </div>
        </div>
        <div className={styles.col12}>
          <Skills query={summary} focusComponent={plan.data?.focusComponent} />
        </div>
        <div className={styles.col8}>
          <ActivitySection goalXp={goalXp} today={today} />
        </div>
        <div className={styles.col4}>
          <WeakSpot query={summary} focusComponent={plan.data?.focusComponent} nextRoute={next?.route} />
        </div>
      </div>
    </div>
  );
}
