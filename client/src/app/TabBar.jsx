import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Icon } from '../design/icons/Icon.jsx';
import { Sheet } from '../design/ui/Sheet.jsx';
import { SegmentedControl } from '../design/ui/Field.jsx';
import { cx } from '../lib/utils/cx.js';
import { TABS, navItem } from './nav.js';
import { usePalette } from './palette.js';
import { useTheme } from './ThemeProvider.jsx';
import styles from './TabBar.module.css';

/**
 * Mobile tab bar (< 768 px): Inicio, Estudiar, Repasar, Progreso, Más. Tabs with several destinations
 * open a bottom sheet (Estudiar: Teoría, Práctica, Simulacros; Repasar: Repaso, Vocabulario;
 * Más: Ajustes, Pruebas, Buscar, Tema). Pruebas stays reachable.
 */
export function TabBar() {
  const [path] = useLocation();
  const [sheetId, setSheetId] = useState(null);
  const { openPalette } = usePalette();
  const { theme, setTheme } = useTheme();
  const tab = TABS.find((t) => t.id === sheetId);

  return (
    <>
      <nav className={styles.tabbar} aria-label="Principal">
        {TABS.map((item) => {
          const active = item.match(path);
          const content = (
            <>
              <Icon name={item.icon} size={24} />
              <span>{item.label}</span>
            </>
          );
          return item.href ? (
            <Link key={item.id} href={item.href} data-tab={item.id} className={cx(styles.tab, active && styles.active)} aria-current={active ? 'page' : undefined}>
              {content}
            </Link>
          ) : (
            <button
              key={item.id}
              type="button"
              data-tab={item.id}
              className={cx(styles.tab, active && styles.active)}
              aria-current={active ? 'page' : undefined}
              aria-haspopup="dialog"
              onClick={() => setSheetId(item.id)}
            >
              {content}
            </button>
          );
        })}
      </nav>
      <Sheet open={Boolean(tab)} onClose={() => setSheetId(null)} title={tab?.sheet ?? ''}>
        <ul className={styles.list}>
          {tab?.items?.map((id) => {
            const item = navItem(id);
            return (
              <li key={id}>
                <Link href={item.href} className={styles.row} onClick={() => setSheetId(null)}>
                  <Icon name={item.icon} size={24} />
                  {item.label}
                  <Icon name="chevron-right" size={20} className={styles.chev} />
                </Link>
              </li>
            );
          })}
          {tab?.extras?.includes('search') ? (
            <li>
              <button
                type="button"
                className={styles.row}
                onClick={() => {
                  setSheetId(null);
                  setTimeout(openPalette, 220);
                }}
              >
                <Icon name="search" size={24} />
                Buscar
                <Icon name="chevron-right" size={20} className={styles.chev} />
              </button>
            </li>
          ) : null}
        </ul>
        {tab?.extras?.includes('theme') ? (
          <div className={styles.theme}>
            <span className="t-small">Tema</span>
            <SegmentedControl
              label="Tema"
              value={theme}
              onChange={setTheme}
              options={[
                { value: 'system', label: 'Sistema', icon: 'monitor' },
                { value: 'light', label: 'Claro', icon: 'sun' },
                { value: 'dark', label: 'Oscuro', icon: 'moon' },
              ]}
            />
          </div>
        ) : null}
      </Sheet>
    </>
  );
}
