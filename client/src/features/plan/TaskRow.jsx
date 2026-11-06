import { Link } from 'wouter';
import { Icon, Shape } from '../../design/icons/Icon.jsx';
import { skillMeta, skillVar } from '../../design/skills.js';
import { XpTag } from '../../design/ui/Tags.jsx';
import { cx } from '../../lib/utils/cx.js';
import { formatMinutes } from '../../lib/utils/format.js';
import { KIND_ICON, progressLabel } from './planUtils.js';
import styles from './TaskRow.module.css';

/**
 * One line of the daily plan (DESIGN.md §7.4 "TaskRow"): status circle, title, subtitle with the
 * component shape, minutes on the right and the XP tag. The whole row is a link.
 *
 * @param {{ item: import('./planUtils.js').PlanItem, component?: string|null, why?: string, index?: number, compact?: boolean }} props
 */
export function TaskRow({ item, component, why, index = 0 }) {
  const meta = component ? skillMeta(component) : null;
  const partial = progressLabel(item);
  const minutes = Math.max(1, Math.round(item.estMinutes));
  return (
    <Link
      href={item.route}
      className={cx(styles.row, item.done && styles.done)}
      style={{ '--i': Math.min(index, 8) }}
      aria-label={`${item.titleEs}. ${item.subtitleEs}.${item.done ? ' Hecho.' : ''}${partial ? ` ${partial}.` : ''}`}
    >
      <span className={styles.status} aria-hidden="true">
        {item.done ? <Icon name="check" size={16} className={styles.tick} /> : partial ? <span className={styles.partial} /> : null}
      </span>
      <span className={styles.text}>
        <span className={styles.title}>{item.titleEs}</span>
        <span className={styles.sub}>
          {meta ? (
            <span style={{ color: skillVar(component) }} className={styles.shape}>
              <Shape shape={meta.shape} size={10} />
            </span>
          ) : (
            <Icon name={KIND_ICON[item.kind] ?? 'pencil'} size={16} />
          )}
          <span>{item.subtitleEs}</span>
          {partial ? <span className={styles.partialText}>{partial}</span> : null}
        </span>
        {why ? <span className={styles.why}>{why}</span> : null}
      </span>
      <span className={styles.min}>{formatMinutes(minutes)}</span>
      <XpTag amount={item.xpEstimate} muted={item.done} />
    </Link>
  );
}
