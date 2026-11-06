import { useEffect, useRef, useState } from 'react';
import { skillMeta, skillVar } from '../skills.js';
import { cx } from '../../lib/utils/cx.js';
import { counterDuration, easeOutQuart } from '../../lib/motion.js';
import { isReducedMotion } from '../../lib/theme/preferences.js';
import { formatNumber } from '../../lib/utils/format.js';
import styles from './Progress.module.css';

// "From zero" fills happen only the first time a bar is seen per session (DESIGN.md §6.3).
const seenBars = new Set();

/**
 * Progress bar. The fill uses `scaleX` (never width). Variants: action (default), xp (gold),
 * component (pass `component` to take its colour).
 * @param {{ value: number, label: string, variant?: 'action'|'xp'|'component', component?: string, id?: string, height?: number, valueText?: string, className?: string }} props
 *   `value` is 0..1; `label` is the accessible name; `id` enables the once-per-session grow from zero.
 */
export function Progress({ value, label, variant = 'action', component, id, height, valueText, className }) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const [shown, setShown] = useState(() => (id && seenBars.has(id) ? clamped : 0));
  useEffect(() => {
    if (id) seenBars.add(id);
    const frame = requestAnimationFrame(() => setShown(clamped));
    return () => cancelAnimationFrame(frame);
  }, [clamped, id]);

  const style = { '--p': shown };
  if (height) style.height = `${height}px`;
  if (variant === 'component' && component) style['--bar'] = skillVar(component);
  return (
    <div
      className={cx(styles.progress, variant === 'xp' && styles.xp, className)}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      aria-valuetext={valueText}
      style={style}
    >
      <i />
    </div>
  );
}

const RADIUS = 43.5;
const CIRC = 2 * Math.PI * RADIUS;

/**
 * Accuracy ring: 96 px, round-capped value in the component colour, percentage in the centre.
 * Without data (`value == null`) the track is dashed and the centre shows an em dash.
 * @param {{ value: number|null, component: string, size?: number, label?: string, className?: string }} props
 *   `value` is 0..1 or null.
 */
export function Ring({ value, component, size = 96, label, className }) {
  const meta = skillMeta(component);
  const has = value != null && Number.isFinite(value);
  const pct = has ? Math.round(Math.max(0, Math.min(1, value)) * 100) : null;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(has ? Math.max(0, Math.min(1, value)) : 0));
    return () => cancelAnimationFrame(frame);
  }, [has, value]);
  const aria = label ?? (has ? `${meta.label}: ${pct} por ciento` : `${meta.label}: sin datos`);
  return (
    <div className={cx(styles.ring, className)} style={{ width: size, height: size, color: skillVar(component) }} role="img" aria-label={aria}>
      <svg viewBox="0 0 96 96" aria-hidden="true">
        <circle className={cx(styles.track, !has && styles.trackEmpty)} cx="48" cy="48" r={RADIUS} />
        {has && (
          <circle
            className={styles.value}
            cx="48"
            cy="48"
            r={RADIUS}
            strokeDasharray={CIRC}
            strokeDashoffset={CIRC * (1 - shown)}
          />
        )}
      </svg>
      <span className={styles.ringLabel} style={{ fontSize: Math.round(size * 0.29), lineHeight: `${size}px` }} aria-hidden="true">
        {has ? (
          <>
            {pct}
            <small>%</small>
          </>
        ) : (
          '—'
        )}
      </span>
    </div>
  );
}

/**
 * Animated number: interpolates to the new value (400 ms + 8 ms per unit, max 900 ms, ease-out quart),
 * shows the final value at once with reduced motion. Tabular figures. Screen readers get the final value.
 * @param {{ value: number, format?: (n: number) => string, from?: number, className?: string }} props
 *   `from` makes the first render count up from that value.
 */
export function AnimatedNumber({ value, format = formatNumber, from, className }) {
  const [display, setDisplay] = useState(from ?? value);
  const current = useRef(from ?? value);
  const reduced = isReducedMotion();
  useEffect(() => {
    const start = current.current;
    if (start === value) return undefined;
    if (reduced) {
      current.current = value;
      return undefined;
    }
    const duration = counterDuration(value - start);
    const t0 = performance.now();
    let frame = 0;
    const step = (now) => {
      const t = Math.min(1, (now - t0) / duration);
      const next = Math.round(start + (value - start) * easeOutQuart(t));
      current.current = next;
      setDisplay(next);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced]);
  return (
    <span className={cx('num', className)}>
      <span aria-hidden="true">{format(reduced ? value : display)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
