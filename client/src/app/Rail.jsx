import { useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Icon } from '../design/icons/Icon.jsx';
import { Tooltip } from '../design/ui/Tooltip.jsx';
import { useMediaQuery } from '../lib/utils/useMediaQuery.js';
import { cx } from '../lib/utils/cx.js';
import { Wordmark } from './Brand.jsx';
import { RAIL_BOTTOM, RAIL_ITEMS, activeRailId } from './nav.js';
import styles from './Rail.module.css';

/**
 * Left rail (the album cover): 232 px with labels from 1280 px, 76 px icon-only below (and in focus
 * layouts), hidden on mobile. The active item is a white sticker that slides under the items with
 * `transform` (300 ms ease-out); keyboard navigation moves it instantly (DESIGN.md §6.3).
 * @param {{ compact?: boolean }} props  `compact` forces the icon-only rail (focus layout)
 */
export function Rail({ compact: forceCompact = false }) {
  const [path] = useLocation();
  const wide = useMediaQuery('(min-width: 1280px)');
  const compact = forceCompact || !wide;
  const navRef = useRef(null);
  const [indicator, setIndicator] = useState(null);
  const [instant, setInstant] = useState(false);
  const activeId = activeRailId(path);
  const lastInput = useRef('pointer');

  useLayoutEffect(() => {
    const measure = () => {
      const nav = navRef.current;
      const active = activeId ? nav?.querySelector(`[data-nav="${activeId}"]`) : null;
      if (!active) {
        setIndicator(null);
        return;
      }
      const a = active.getBoundingClientRect();
      const n = nav.getBoundingClientRect();
      setIndicator({ x: a.left - n.left + nav.scrollLeft, y: a.top - n.top + nav.scrollTop, w: a.width, h: a.height });
    };
    measure();
    setInstant(lastInput.current === 'keyboard');
    window.addEventListener('resize', measure);
    document.fonts?.ready?.then(measure);
    return () => window.removeEventListener('resize', measure);
  }, [activeId, compact]);

  const onKeyDown = (event) => {
    lastInput.current = 'keyboard';
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const links = [...navRef.current.querySelectorAll('a[data-nav]')];
    const index = links.indexOf(document.activeElement);
    if (index === -1) return;
    event.preventDefault();
    const next = (index + (event.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length;
    links[next].focus();
  };

  const renderItem = (item) => {
    const link = (
      <Link key={item.id} href={item.href} className={styles.item} data-nav={item.id} aria-current={activeId === item.id ? 'page' : undefined}>
        <Icon name={item.icon} size={24} />
        <span className={compact ? 'sr-only' : undefined}>{item.label}</span>
      </Link>
    );
    return compact ? (
      <Tooltip key={item.id} label={item.label} side="right" className={styles.tipWrap}>
        {link}
      </Tooltip>
    ) : (
      link
    );
  };

  const groups = [0, 1, 2].map((g) => RAIL_ITEMS.filter((item) => item.group === g));

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the nav only tracks input modality and arrow-key focus; the links are the controls
    <nav
      ref={navRef}
      className={cx(styles.rail, compact && styles.compact)}
      aria-label="Principal"
      onKeyDown={onKeyDown}
      onPointerDown={() => {
        lastInput.current = 'pointer';
      }}
    >
      <Wordmark compact={compact} onShell />
      {indicator ? (
        <span
          className={cx(styles.indicator, instant && styles.instant)}
          style={{ width: indicator.w, height: indicator.h, transform: `translate(${indicator.x}px, ${indicator.y}px)` }}
          aria-hidden="true"
        />
      ) : null}
      {groups.map((items, i) => (
        <div key={i} className={styles.group}>
          {items.map(renderItem)}
        </div>
      ))}
      <div className={cx(styles.group, styles.bottom)}>{RAIL_BOTTOM.map(renderItem)}</div>
    </nav>
  );
}
