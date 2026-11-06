import { cx } from '../../lib/utils/cx.js';
import styles from './Card.module.css';

/**
 * Surface container. The paper is flat: `well` (grey pozo, radius 16) groups things without a border;
 * `outline` uses a hairline; `raised` is for objects that peel off the page (flashcards).
 * @param {{ variant?: 'well'|'outline'|'raised', tint?: string, as?: any, className?: string, children: import('react').ReactNode } & Record<string, any>} props
 *   `tint` sets a CSS colour variable (e.g. `var(--skill-uoe-tint)`) as the well background.
 */
export function Card({ variant = 'well', tint, as, className, style, children, ...rest }) {
  const Tag = as ?? 'div';
  return (
    <Tag className={cx(styles.card, styles[variant], className)} style={tint ? { ...style, '--tint': tint } : style} {...rest}>
      {children}
    </Tag>
  );
}

/**
 * Section heading row with a hairline underneath: title left, optional meta/action right.
 * @param {{ title: import('react').ReactNode, meta?: import('react').ReactNode, level?: 2|3, id?: string, className?: string }} props
 */
export function SectionHead({ title, meta, level = 2, id, className }) {
  const Tag = `h${level}`;
  return (
    <div className={cx(styles.head, className)}>
      <Tag id={id} className="t-h3">
        {title}
      </Tag>
      {meta ? <div className={styles.headMeta}>{meta}</div> : null}
    </div>
  );
}
