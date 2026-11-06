import { Icon } from '../icons/Icon.jsx';
import { Slot } from './Sticker.jsx';
import { cx } from '../../lib/utils/cx.js';
import styles from './Feedback.module.css';

/**
 * Skeleton block with the shape of the content. Render it only through `useSkeletonGate`
 * (after 300 ms, for at least 400 ms). `shape`: rect (default), text, circle, sticker.
 * @param {{ shape?: 'rect'|'text'|'circle'|'sticker', width?: number|string, height?: number|string, className?: string }} props
 */
export function Skeleton({ shape = 'rect', width, height, className }) {
  const style = { width, height };
  if (shape === 'text') style.height = height ?? 14;
  if (shape === 'circle') {
    style.width = width ?? 96;
    style.height = height ?? style.width;
  }
  if (shape === 'sticker') {
    style.width = width ?? 132;
    style.aspectRatio = '3 / 4';
  }
  return <span className={cx(styles.skeleton, shape === 'circle' && styles.circle, shape === 'sticker' && styles.stickerShape, className)} style={style} aria-hidden="true" />;
}

/**
 * Empty state: a numbered-slot style hole with an icon, a headline, one sentence and one action.
 * @param {{ icon?: string, title: string, text?: string, action?: import('react').ReactNode, className?: string }} props
 */
export function EmptyState({ icon = 'album', title, text, action, className }) {
  return (
    <div className={cx(styles.empty, className)}>
      <Slot size="m" className={styles.emptySlot} ariaLabel={title}>
        <Icon name={icon} size={32} className={styles.emptyIcon} />
      </Slot>
      <h3 className="t-h4">{title}</h3>
      {text ? <p className={styles.emptyText}>{text}</p> : null}
      {action}
    </div>
  );
}

const BANNER_ICON = { error: 'alert', warning: 'alert', info: 'info', success: 'check-circle' };

/**
 * In-page banner (never floating). `kind`: error, warning, info, success. Always icon + text.
 * @param {{ kind?: 'error'|'warning'|'info'|'success', title?: string, children?: import('react').ReactNode, action?: import('react').ReactNode, className?: string, role?: string }} props
 */
export function Banner({ kind = 'info', title, children, action, className, role }) {
  return (
    <div className={cx(styles.banner, styles[`b_${kind}`], className)} role={role ?? (kind === 'error' ? 'alert' : 'status')}>
      <Icon name={BANNER_ICON[kind]} size={20} className={styles.bannerIcon} />
      <div className={styles.bannerBody}>
        {title ? <b>{title}</b> : null}
        {children ? <span>{children}</span> : null}
      </div>
      {action ? <div className={styles.bannerAction}>{action}</div> : null}
    </div>
  );
}
