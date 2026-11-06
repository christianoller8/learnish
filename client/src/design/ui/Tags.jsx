import { Icon, Shape } from '../icons/Icon.jsx';
import { skillMeta, skillVar } from '../skills.js';
import { cx } from '../../lib/utils/cx.js';
import { formatXp } from '../../lib/utils/format.js';
import styles from './Tags.module.css';

/**
 * Component chip: the component's shape (in its colour) plus its name in ink. Never colour on text.
 * With `onClick` it is a filter toggle (`selected` draws an ink border).
 * @param {{ component: string, selected?: boolean, onClick?: () => void, className?: string, label?: string }} props
 */
export function ComponentChip({ component, selected, onClick, className, label }) {
  const meta = skillMeta(component);
  const body = (
    <>
      <span style={{ color: skillVar(component) }} className={styles.shapeWrap}>
        <Shape shape={meta.shape} size={10} />
      </span>
      {label ?? meta.label}
    </>
  );
  if (onClick) {
    return (
      <button type="button" className={cx(styles.chip, styles.chipButton, selected && styles.chipSelected, className)} aria-pressed={!!selected} onClick={onClick}>
        {body}
      </button>
    );
  }
  return <span className={cx(styles.chip, className)}>{body}</span>;
}

/**
 * Status pill (read only). Kinds: new (gold), progress (warning), done (success + check),
 * locked (neutral + lock), focus (ink outline "Prioridad").
 * @param {{ kind: 'new'|'progress'|'done'|'locked'|'focus', children: import('react').ReactNode, className?: string }} props
 */
export function Pill({ kind, children, className }) {
  const icon = kind === 'done' ? 'check' : kind === 'locked' ? 'lock' : null;
  return (
    <span className={cx(styles.pill, styles[`pill_${kind}`], className)}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </span>
  );
}

/**
 * "+40 XP" tag. `muted` when the task is already done.
 * @param {{ amount: number, muted?: boolean, className?: string }} props
 */
export function XpTag({ amount, muted, className }) {
  return <span className={cx(styles.xpTag, muted && styles.xpMuted, className)}>{formatXp(amount)}</span>;
}

/**
 * Number disc (levels, sticker numbers). `tone` ink (filled) or outline.
 * @param {{ children: import('react').ReactNode, tone?: 'ink'|'outline', className?: string, title?: string }} props
 */
export function Disc({ children, tone = 'ink', className, title }) {
  return (
    <span className={cx(styles.disc, tone === 'outline' && styles.discOutline, className)} title={title}>
      {children}
    </span>
  );
}

/**
 * Keyboard key. `<Kbd>Ctrl</Kbd><Kbd>K</Kbd>`.
 * @param {{ children: import('react').ReactNode, className?: string }} props
 */
export function Kbd({ children, className }) {
  return <kbd className={cx(styles.kbd, className)}>{children}</kbd>;
}

/**
 * XP coin: gold foil disc with a star.
 * @param {{ size?: number, className?: string }} props
 */
export function Coin({ size = 22, className }) {
  return (
    <span className={cx(styles.coin, className)} style={{ '--coin': `${size}px` }} aria-hidden="true">
      <Icon name="star" size={Math.round(size * 0.55)} className={styles.coinStar} />
    </span>
  );
}

/**
 * Streak flame; outlined when the streak is at risk or empty.
 * @param {{ lit?: boolean, size?: number, className?: string }} props
 */
export function Flame({ lit = true, size = 20, className }) {
  return <Icon name={lit ? 'flame' : 'flame-outline'} size={size} className={cx(styles.flame, !lit && styles.flameOut, className)} />;
}
