import { cx } from '../../lib/utils/cx.js';
import styles from './LevelMeter.module.css';

/**
 * Five-bar input meter (DESIGN.md Recorder): bars light up with the microphone level (0-1). Decorative:
 * the recording state is announced in text next to it.
 * @param {{ level: number, active: boolean }} props
 */
export function LevelMeter({ level, active }) {
  return (
    <span className={styles.meter} aria-hidden="true">
      {[0.12, 0.28, 0.46, 0.64, 0.82].map((threshold, index) => (
        <i key={threshold} className={cx(active && level >= threshold && styles.on)} style={{ '--h': `${10 + index * 5}px` }} />
      ))}
    </span>
  );
}
