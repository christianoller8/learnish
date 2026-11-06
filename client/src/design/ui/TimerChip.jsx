import { Icon } from '../icons/Icon.jsx';
import { formatClock } from '../../lib/utils/format.js';
import { cx } from '../../lib/utils/cx.js';
import styles from './TimerChip.module.css';

/**
 * Timer state from remaining seconds (countdown): normal, warning (<= 5 min), critical (<= 1 min).
 * @param {number} seconds
 * @returns {'normal'|'warning'|'critical'}
 */
export function timerTone(seconds) {
  if (seconds <= 60) return 'critical';
  if (seconds <= 300) return 'warning';
  return 'normal';
}

/**
 * Timer chip (`role="timer"`, not announced every second; announce 10/5/1 min in a separate
 * `role="status"`). Modes: countdown (tone from remaining time), elapsed (grey), phase (Speaking).
 * @param {{ seconds: number, mode?: 'countdown'|'elapsed'|'phase', paused?: boolean, label?: string, className?: string }} props
 */
export function TimerChip({ seconds, mode = 'countdown', paused = false, label, className }) {
  const tone = paused ? 'paused' : mode === 'countdown' ? timerTone(seconds) : 'normal';
  const name = label ?? (mode === 'countdown' ? 'Tiempo restante' : mode === 'elapsed' ? 'Tiempo transcurrido' : 'Tiempo de la fase');
  return (
    <span className={cx(styles.chip, styles[tone])} role="timer" aria-label={`${name}: ${formatClock(seconds)}${paused ? ', en pausa' : ''}`} aria-live="off">
      <Icon name={paused ? 'pause' : mode === 'elapsed' ? 'clock' : 'timer'} size={16} />
      <span className={cx('num', className)}>{formatClock(seconds)}</span>
    </span>
  );
}
