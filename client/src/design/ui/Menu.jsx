import { cloneElement, useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'wouter';
import { Icon } from '../icons/Icon.jsx';
import { cx } from '../../lib/utils/cx.js';
import styles from './Menu.module.css';

/**
 * Popover menu (`role="menu"`) anchored to its trigger. Esc / outside click close it and return focus;
 * Up/Down/Home/End move between items; the panel scales in from the trigger (origin-aware).
 *
 * Items: `{ label, icon?, href?, onSelect?, checked?, disabled?, kind?: 'separator' }`.
 * @param {{ trigger: import('react').ReactElement, items: ({ label: string, icon?: string, href?: string, onSelect?: () => void, checked?: boolean, disabled?: boolean } | { kind: 'separator' })[], align?: 'start'|'end', className?: string, label?: string }} props
 *   `trigger` must be a single element that accepts `onClick`, `aria-haspopup`, `aria-expanded`, `aria-controls`.
 */
export function Menu({ trigger, items, align = 'end', className, label }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const wrapRef = useRef(null);
  const panelRef = useRef(null);

  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) wrapRef.current?.querySelector('[aria-haspopup]')?.focus();
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const first = panelRef.current?.querySelector('[role^="menuitem"]:not([aria-disabled="true"])');
    first?.focus();
    const onPointer = (event) => {
      if (!wrapRef.current?.contains(event.target)) close(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open, close]);

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
      return;
    }
    const nodes = [...panelRef.current.querySelectorAll('[role^="menuitem"]:not([aria-disabled="true"])')];
    const index = nodes.indexOf(document.activeElement);
    let next = -1;
    if (event.key === 'ArrowDown') next = (index + 1) % nodes.length;
    if (event.key === 'ArrowUp') next = (index - 1 + nodes.length) % nodes.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = nodes.length - 1;
    if (next >= 0) {
      event.preventDefault();
      nodes[next].focus();
    }
    if (event.key === 'Tab') close(false);
  };

  const triggerEl = cloneElement(trigger, {
    'aria-haspopup': 'menu',
    'aria-expanded': open,
    'aria-controls': open ? id : undefined,
    onClick: (event) => {
      trigger.props.onClick?.(event);
      setOpen((v) => !v);
    },
  });

  return (
    <span className={cx(styles.wrap, className)} ref={wrapRef}>
      {triggerEl}
      {open ? (
        // eslint-disable-next-line jsx-a11y/interactive-supports-focus -- focus lives on the menu items (roving)
        <div ref={panelRef} id={id} role="menu" aria-label={label} className={cx(styles.panel, align === 'start' ? styles.start : styles.end)} onKeyDown={onKeyDown}>
          {items.map((item, i) => {
            if ('kind' in item && item.kind === 'separator') return <hr key={`sep-${i}`} className={styles.sep} />;
            const common = {
              role: item.checked === undefined ? 'menuitem' : 'menuitemradio',
              'aria-checked': item.checked === undefined ? undefined : item.checked,
              'aria-disabled': item.disabled || undefined,
              className: styles.item,
              tabIndex: -1,
            };
            const body = (
              <>
                {item.icon ? <Icon name={item.icon} size={20} /> : <span className={styles.iconSpace} />}
                <span className={styles.itemLabel}>{item.label}</span>
                {item.checked ? <Icon name="check" size={16} className={styles.check} /> : null}
              </>
            );
            if (item.href && !item.disabled) {
              return (
                <Link key={item.label} href={item.href} {...common} onClick={() => close(false)}>
                  {body}
                </Link>
              );
            }
            return (
              <button
                key={item.label}
                type="button"
                {...common}
                onClick={() => {
                  if (item.disabled) return;
                  item.onSelect?.();
                  close(item.checked === undefined);
                }}
              >
                {body}
              </button>
            );
          })}
        </div>
      ) : null}
    </span>
  );
}
