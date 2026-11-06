import { Icon } from '../../design/icons/Icon.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { Card } from '../../design/ui/Card.jsx';
import { Banner, Skeleton } from '../../design/ui/Feedback.jsx';
import { AnimatedNumber, Progress } from '../../design/ui/Progress.jsx';
import { Flame, Pill, XpTag } from '../../design/ui/Tags.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { useGamification } from '../../lib/query/hooks.js';
import { cx } from '../../lib/utils/cx.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { freezeLine, goalHint, streakLine, weekDots } from './dashboardUtils.js';
import styles from './GoalCard.module.css';

/**
 * Daily goal and streak panel of Inicio (DESIGN.md §8.1): XP of today against the goal, the bar, a hint,
 * the streak sentence and the seven dots of the week.
 * @param {{ today: string }} props
 */
export function GoalCard({ today }) {
  const query = useGamification();
  const showSkeleton = useSkeletonGate(query.isPending);
  const data = query.data;

  if (query.isError) {
    return (
      <Card as="aside" aria-label="Objetivo de hoy y racha" className={styles.goal}>
        <Banner
          kind="error"
          title="No he podido cargar tu objetivo"
          action={
            <Button size="sm" onClick={() => query.refetch()}>
              Reintentar
            </Button>
          }
        >
          {errorMessage(query.error)}
        </Banner>
      </Card>
    );
  }
  if (!data) {
    return (
      <Card as="aside" aria-label="Objetivo de hoy y racha" className={styles.goal} aria-busy="true">
        {showSkeleton ? (
          <div className={styles.skeleton} aria-hidden="true">
            <Skeleton height={22} width="60%" />
            <Skeleton height={44} width="40%" />
            <Skeleton height={10} />
            <Skeleton height={30} />
          </div>
        ) : null}
      </Card>
    );
  }

  const { dailyGoal, streak, week } = data;
  const streakText = streakLine(streak);
  const dots = weekDots(week, today);
  const hint = goalHint(dailyGoal);

  return (
    <Card as="aside" aria-label="Objetivo de hoy y racha" className={styles.goal}>
      <div className={styles.top}>
        <h2 className="t-h4">Objetivo de hoy</h2>
        {dailyGoal.met ? (
          <Pill kind="done">Cumplido</Pill>
        ) : (
          <span className={styles.bonus}>
            <XpTag amount={dailyGoal.bonusXp} />
            <span className="sr-only"> de bonus al cumplirlo</span>
          </span>
        )}
      </div>
      <div className={styles.value}>
        <b className="t-num-xl">
          <AnimatedNumber value={dailyGoal.todayXp} from={0} />
        </b>
        <span>de {dailyGoal.goalXp} XP</span>
      </div>
      <Progress
        id="daily-goal"
        variant="xp"
        height={10}
        value={dailyGoal.goalXp > 0 ? dailyGoal.todayXp / dailyGoal.goalXp : 0}
        label="Objetivo diario"
        valueText={`${dailyGoal.todayXp} de ${dailyGoal.goalXp} XP`}
        className={styles.bar}
      />
      <p className={styles.hint} aria-live="polite">
        {hint}
      </p>

      <div className={styles.sep} aria-hidden="true" />

      <div className={styles.streak}>
        <Flame lit={streakText.lit} size={22} className={cx(styles.flame, streakText.lit && styles.flameLit)} />
        <b>{streakText.title}</b>
      </div>
      <ol className={styles.week} aria-label="Esta semana">
        {dots.map((dot) => (
          <li
            key={dot.date}
            className={cx(styles.day, dot.studied && styles.done, dot.frozen && styles.frozen, dot.isToday && styles.today, dot.future && styles.future)}
            aria-current={dot.isToday ? 'date' : undefined}
          >
            <span className={styles.dot} title={dot.frozen ? 'Protegido' : undefined}>
              {dot.studied ? <Icon name="check" size={16} /> : dot.frozen ? <Icon name="shield-check" size={16} /> : null}
            </span>
            <span aria-hidden="true">{dot.letter}</span>
            <span className="sr-only">
              {dot.studied
                ? dot.goalMet
                  ? 'estudiaste y cumpliste el objetivo'
                  : 'estudiaste'
                : dot.frozen
                  ? 'Protegido: un protector de racha cubrió este día'
                  : dot.future
                    ? 'por llegar'
                    : 'sin estudio'}
            </span>
          </li>
        ))}
      </ol>
      <p className={styles.hint}>{streakText.hint}</p>
      {streak.freezes ? (
        <p className={styles.freezes}>
          <Icon name="shield-check" size={16} />
          <span>{freezeLine(streak.freezes)}</span>
        </p>
      ) : null}
    </Card>
  );
}
