import { forwardRef } from 'react';
import { Link } from 'wouter';
import { Icon } from '../icons/Icon.jsx';
import { cx } from '../../lib/utils/cx.js';
import styles from './Button.module.css';

/**
 * @typedef {object} ButtonProps
 * @property {'primary'|'secondary'|'ghost'|'danger'} [variant]  default "secondary"
 * @property {'sm'|'md'|'lg'} [size]  32 / 40 / 48 px, default "md"
 * @property {string} [icon]  icon name (see design/icons/paths.js), shown before the label
 * @property {string} [iconAfter]  icon name shown after the label
 * @property {boolean} [loading]  spinner instead of the icon, same width, `aria-busy`
 * @property {boolean} [done]  check icon + `doneLabel` (the parent resets it after ~1.2 s)
 * @property {string} [doneLabel]  participle shown when `done` ("Guardado")
 * @property {string} [label]  required for icon-only buttons (aria-label)
 * @property {string} [href]  renders a router link styled as a button
 * @property {boolean} [block]
 */

/**
 * Button: primary (action), secondary (paper), ghost, danger (confirmations only).
 * Press scales to .97 in 120 ms; disabled uses the neutral surface; loading keeps the width.
 * Without children it is an icon button and `label` becomes its accessible name.
 * @type {import('react').ForwardRefExoticComponent<ButtonProps & import('react').ButtonHTMLAttributes<HTMLButtonElement> & import('react').RefAttributes<HTMLButtonElement>>}
 */
export const Button = forwardRef(function Button(
  {
    variant = 'secondary',
    size = 'md',
    icon,
    iconAfter,
    loading = false,
    done = false,
    doneLabel,
    label,
    href,
    block = false,
    className,
    children,
    disabled,
    type = 'button',
    ...rest
  },
  ref,
) {
  const iconOnly = children == null && !done;
  const classes = cx(
    styles.btn,
    styles[variant],
    styles[size],
    iconOnly && styles.iconOnly,
    block && styles.block,
    loading && styles.loading,
    done && styles.done,
    className,
  );
  const lead = loading ? <span className={styles.spinner} aria-hidden="true" /> : done ? <Icon name="check" size={size === 'lg' ? 20 : 16} /> : icon ? <Icon name={icon} size={size === 'sm' ? 16 : 20} /> : null;
  const content = (
    <>
      {lead}
      {!iconOnly && <span className={styles.label}>{done && doneLabel ? doneLabel : children}</span>}
      {iconAfter && !loading && !done ? <Icon name={iconAfter} size={size === 'sm' ? 16 : 20} /> : null}
    </>
  );

  if (href && !disabled) {
    return (
      <Link href={href} className={classes} aria-label={iconOnly ? label : undefined} {...rest}>
        {content}
      </Link>
    );
  }
  return (
    <button
      ref={ref}
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      aria-label={iconOnly ? label : undefined}
      {...rest}
    >
      {content}
    </button>
  );
});
