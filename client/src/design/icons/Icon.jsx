import { memo } from 'react';
import { ICONS, SHAPES } from './paths.js';
import styles from './Icon.module.css';

/**
 * Hidden SVG sprite with every icon and component shape. Mount once (App does it);
 * `<Icon>` and `<ComponentShape>` reference it with `<use>`.
 */
export const IconSprite = memo(function IconSprite() {
  return (
    <svg className={styles.sprite} width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        {Object.entries(ICONS).map(([name, icon]) => (
          <symbol
            key={name}
            id={`i-${name}`}
            viewBox="0 0 24 24"
            dangerouslySetInnerHTML={{ __html: icon.body }}
          />
        ))}
        {Object.entries(SHAPES).map(([name, body]) => (
          <symbol key={name} id={`s-${name}`} viewBox="0 0 24 24" dangerouslySetInnerHTML={{ __html: body }} />
        ))}
      </defs>
    </svg>
  );
});

/**
 * Sprite icon (24 grid, 1.75 stroke). Decorative by default; pass `label` for a standalone icon.
 * @param {{ name: string, size?: 16|20|24|32, label?: string, className?: string, spin?: boolean }} props
 */
export function Icon({ name, size = 20, label, className = '', spin = false }) {
  const solid = ICONS[name]?.fill;
  const classes = [styles.icon, solid ? styles.solid : '', spin ? styles.spin : '', className]
    .filter(Boolean)
    .join(' ');
  return (
    <svg
      className={classes}
      width={size}
      height={size}
      focusable="false"
      aria-hidden={label ? undefined : 'true'}
      role={label ? 'img' : undefined}
      aria-label={label}
    >
      <use href={`#i-${name}`} />
    </svg>
  );
}

/**
 * Filled shape that encodes an exam component (square, diamond, triangle, circle, capsule).
 * @param {{ shape: 'square'|'diamond'|'triangle'|'circle'|'capsule', size?: number, className?: string }} props
 */
export function Shape({ shape, size = 12, className = '' }) {
  return (
    <svg className={`${styles.shape} ${className}`} width={size} height={size} aria-hidden="true" focusable="false">
      <use href={`#s-${shape}`} />
    </svg>
  );
}
