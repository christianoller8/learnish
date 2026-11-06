import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import { cx } from '../../lib/utils/cx.js';
import styles from './Tabs.module.css';

/**
 * Tab list with a sliding ink indicator (transform + scaleX, 220 ms). Controlled.
 * Panels are rendered by the caller; give each `role="tabpanel"` and `id={tabPanelId(idBase, value)}`
 * and `aria-labelledby={tabId(idBase, value)}`. Arrow keys move and activate.
 * @param {{ label: string, value: string, onChange: (value: string) => void, items: { value: string, label: string, count?: number }[], idBase?: string, className?: string }} props
 */
export function Tabs({ label, value, onChange, items, idBase, className }) {
  const autoId = useId();
  const base = idBase ?? autoId;
  const listRef = useRef(null);
  const [ink, setInk] = useState({ x: 0, w: 0, ready: false });

  const measure = useCallback(() => {
    const list = listRef.current;
    const active = list?.querySelector('[aria-selected="true"]');
    if (!list || !active) return;
    setInk({ x: active.offsetLeft, w: active.offsetWidth, ready: true });
  }, []);

  useLayoutEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure, value, items]);

  const onKeyDown = (event) => {
    const index = items.findIndex((i) => i.value === value);
    let next = -1;
    if (event.key === 'ArrowRight') next = (index + 1) % items.length;
    if (event.key === 'ArrowLeft') next = (index - 1 + items.length) % items.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = items.length - 1;
    if (next >= 0) {
      event.preventDefault();
      onChange(items[next].value);
      listRef.current?.querySelectorAll('[role="tab"]')[next]?.focus();
    }
  };

  return (
    // eslint-disable-next-line jsx-a11y/interactive-supports-focus -- the tabs inside are the tab stops (roving tabindex)
    <div className={cx(styles.tabs, className)} role="tablist" aria-label={label} ref={listRef} onKeyDown={onKeyDown}>
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          id={tabId(base, item.value)}
          aria-controls={tabPanelId(base, item.value)}
          aria-selected={item.value === value}
          tabIndex={item.value === value ? 0 : -1}
          onClick={() => onChange(item.value)}
        >
          {item.label}
          {item.count != null ? <span className={styles.count}>{item.count}</span> : null}
        </button>
      ))}
      <span
        className={cx(styles.ink, ink.ready && styles.inkReady)}
        style={{ transform: `translateX(${ink.x}px) scaleX(${ink.w / 100})` }}
        aria-hidden="true"
      />
    </div>
  );
}

export const tabId = (base, value) => `${base}-tab-${value}`;
export const tabPanelId = (base, value) => `${base}-panel-${value}`;
