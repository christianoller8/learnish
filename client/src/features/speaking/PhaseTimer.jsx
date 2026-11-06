import { cx } from '../../lib/utils/cx.js';
import { formatClock } from '../../lib/utils/format.js';
import styles from './PhaseTimer.module.css';

const RADIUS = 52;
const CIRC = 2 * Math.PI * RADIUS;

/**
 * Phase timer (DESIGN.md §7.4 PhaseTimer): 120 px ring with `mm:ss` and the phase name. Warning at 10 s and
 * critical at 5 s change colour only (a double pulse is added unless motion is reduced). `role="timer"` is
 * not announced every second.
 * @param {{ seconds: number, totalSeconds: number, label: string, running: boolean }} props
 */
export function PhaseTimer({ seconds, totalSeconds, label, running }) {
  const fraction = totalSeconds > 0 ? Math.max(0, Math.min(1, seconds / totalSeconds)) : 0;
  const tone = seconds <= 5 ? 'critical' : seconds <= 10 ? 'warning' : 'normal';
  return (
    <div className={cx(styles.timer, styles[tone], running && seconds <= 10 && seconds > 0 && styles.pulse)} role="timer" aria-label={`${label}: ${formatClock(seconds)}`} aria-live="off">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className={styles.track} cx="60" cy="60" r={RADIUS} />
        <circle className={styles.value} cx="60" cy="60" r={RADIUS} strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - fraction)} />
      </svg>
      <span className={styles.clock}>
        <b className="num">{formatClock(seconds)}</b>
        <small>{label}</small>
      </span>
    </div>
  );
}
