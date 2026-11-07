import { cloneElement, useEffect, useId, useRef, useState } from 'react';
import { cx } from '../../lib/utils/cx.js';
import styles from './Tooltip.module.css';

const SHOW_DELAY = 500;
const WARM_MS = 400;
let warmUntil = 0; // after one tooltip, neighbours open instantly and without animation

/**
 * Tooltip on hover/focus: 500 ms delay the first time, instant (and un-animated) for the next one.
 * Wrap one focusable element; the tooltip describes it via `aria-describedby`. Never put essential
 * information only in a tooltip.
 * `disabled` keeps the wrapper (so the child is never remounted) but shows nothing.
 * @param {{ label: string, side?: 'top'|'bottom'|'right', children: import('react').ReactElement, className?: string, disabled?: boolean }} props
 */
export function Tooltip({ label, side = 'top', children, className, disabled = false }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [instant, setInstant] = useState(false);
  const timer = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);

  const show = () => {
    clearTimeout(timer.current);
    if (disabled) return;
    const warm = Date.now() < warmUntil;
    setInstant(warm);
    if (warm) setOpen(true);
    else timer.current = setTimeout(() => setOpen(true), SHOW_DELAY);
  };
  const hide = () => {
    clearTimeout(timer.current);
    if (open) warmUntil = Date.now() + WARM_MS;
    setOpen(false);
  };

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- the wrapper only listens; the child is the focusable control
    <span className={cx(styles.wrap, className)} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide} onKeyDown={(e) => e.key === 'Escape' && hide()}>
      {cloneElement(children, { 'aria-describedby': open ? id : undefined })}
      {open && !disabled ? (
        <span role="tooltip" id={id} className={cx(styles.tip, styles[side], instant && styles.instant)}>
          {label}
        </span>
      ) : null}
    </span>
  );
}
