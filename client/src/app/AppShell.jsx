import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { ToastRegion } from '../design/ui/Toast.jsx';
import { dur, ease } from '../lib/motion.js';
import { cx } from '../lib/utils/cx.js';
import { Rail } from './Rail.jsx';
import { ShortcutsDialog } from './ShortcutsDialog.jsx';
import { TabBar } from './TabBar.jsx';
import { TopBar } from './TopBar.jsx';
import { PaletteContext, isEditable } from './palette.js';
import { useReducedMotion } from './ThemeProvider.jsx';
import styles from './AppShell.module.css';

const MotionDiv = motion.div;

/**
 * App shell: skip link, rail, top bar, `<main id="main">` and the mobile tab bar.
 *
 * `layout`: "default" (full navigation), "focus" (compact rail, no top bar, no tab bar: players and the
 * mock exam draw their own header), "bare" (no navigation at all: /welcome).
 * Route changes animate only `<main>`: exit 120 ms opacity, enter 220 ms opacity + 8 px rise
 * (opacity only with reduced motion). Focus moves to `<main>` after each navigation.
 *
 * @param {{ layout?: 'default'|'focus'|'bare', title?: string, palette?: import('react').ReactNode, children: import('react').ReactNode }} props
 *   `palette` is the command palette element (rendered once, controlled through context).
 */
export function AppShell({ layout = 'default', title, palette, children }) {
  const [path] = useLocation();
  const reduced = useReducedMotion();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const mainRef = useRef(null);
  const firstRender = useRef(true);

  const openPalette = useCallback(() => setPaletteOpen(true), []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const openShortcuts = useCallback(() => setShortcutsOpen(true), []);

  useEffect(() => {
    const onKeyDown = (event) => {
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (mod || event.altKey || isEditable(event.target)) return;
      if (event.key === '/') {
        event.preventDefault();
        setPaletteOpen(true);
      } else if (event.key === '?') {
        event.preventDefault();
        setShortcutsOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Per-route document title, scroll reset and focus on <main> (not on the very first render).
  useEffect(() => {
    document.title = title ? `${title} | Learnish` : 'Learnish';
  }, [title]);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [path]);

  const palettes = useMemo(() => ({ open: paletteOpen, openPalette, closePalette, openShortcuts }), [paletteOpen, openPalette, closePalette, openShortcuts]);
  const bare = layout === 'bare';
  const focus = layout === 'focus';

  const variants = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1, transition: { duration: dur.fast } }, exit: { opacity: 0, transition: { duration: dur.fast } } }
    : {
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0, transition: { duration: dur.base, ease: ease.out } },
        exit: { opacity: 0, transition: { duration: dur.press } },
      };

  return (
    <PaletteContext.Provider value={palettes}>
      <a
        className={styles.skip}
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
        }}
      >
        Saltar al contenido
      </a>
      <div className={cx(styles.app, focus && styles.focus, bare && styles.bare)}>
        {!bare && <Rail compact={focus} />}
        <div className={styles.column}>
          {!bare && !focus && <TopBar title={title} />}
          <main id="main-content" ref={mainRef} tabIndex={-1} className={styles.main}>
            <AnimatePresence mode="wait" initial={false}>
              <MotionDiv key={path} className={cx(styles.page, bare && styles.pageBare)} {...variants}>
                {children}
              </MotionDiv>
            </AnimatePresence>
          </main>
        </div>
        {!bare && !focus && <TabBar />}
      </div>
      <ToastRegion />
      {palette}
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </PaletteContext.Provider>
  );
}
