import { Banner, Skeleton } from '../../design/ui/Feedback.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { AnimatedNumber, Progress } from '../../design/ui/Progress.jsx';
import { Coin, Disc } from '../../design/ui/Tags.jsx';
import { Sticker } from '../../design/ui/Sticker.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { useGamification } from '../../lib/query/hooks.js';
import { formatNumber } from '../../lib/utils/format.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import styles from './LevelHeader.module.css';

/**
 * Top of Logros (DESIGN.md §8.9): "Nivel 7, Oído fino", total XP, the level bar (current disc, XP bar, next disc)
 * and the gold level sticker.
 */
export function LevelHeader() {
  const query = useGamification();
  const showSkeleton = useSkeletonGate(query.isPending);
  const data = query.data;

  if (query.isError) {
    return (
      <Banner
        kind="error"
        title="No he podido cargar tu nivel"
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
  if (!data) {
    return (
      <div className={styles.head} aria-busy="true">
        {showSkeleton ? (
          <div className={styles.skeleton} aria-hidden="true">
            <Skeleton height={44} width="50%" />
            <Skeleton height={14} />
          </div>
        ) : (
          <h1 className="t-h2 sr-only">Logros</h1>
        )}
      </div>
    );
  }

  const { level, xp, levels } = data;
  const next = level.isMax ? null : levels.find((l) => l.level === level.level + 1);
  const toNext = level.xpForNextLevel != null ? level.xpForNextLevel - level.xpIntoLevel : 0;

  return (
    <header className={styles.head}>
      <div className={styles.text}>
        <h1 className="t-h2">
          Nivel {level.level}, {level.title}
        </h1>
        <p className={styles.xp}>
          <Coin size={22} />
          <b className="t-num">
            <AnimatedNumber value={xp.total} from={0} />
          </b>
          <span>XP en total</span>
        </p>
        <div className={styles.bar}>
          <Disc>{level.level}</Disc>
          <Progress
            id="level-bar"
            variant="xp"
            height={10}
            value={level.isMax ? 1 : level.progress}
            label="Progreso hacia el siguiente nivel"
            valueText={level.isMax ? 'Nivel máximo' : `${level.xpIntoLevel} de ${level.xpForNextLevel} XP`}
          />
          <Disc tone="outline">{level.isMax ? level.level : level.level + 1}</Disc>
        </div>
        <p className={styles.hint}>
          {level.isMax
            ? 'Nivel máximo. Campeón del B2 First.'
            : `${formatNumber(level.xpIntoLevel)} de ${formatNumber(level.xpForNextLevel)} XP. Te faltan ${formatNumber(toNext)} para ${next ? `«${next.title}»` : 'el siguiente nivel'}.`}
        </p>
      </div>
      <div className={styles.sticker} aria-hidden="true">
        <Sticker variant="gold-level" size="m" number={level.level} big={level.level} title={level.title} sheen tilt={-3} />
      </div>
    </header>
  );
}
