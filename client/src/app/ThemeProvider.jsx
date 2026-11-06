import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useProfile } from '../lib/query/hooks.js';
import {
  MOTION_KEY,
  MOTION_VALUES,
  THEME_KEY,
  THEME_VALUES,
  applyMotion,
  applyTheme,
  readStoredPreference,
  shouldReduceMotion,
  writeStoredPreference,
} from '../lib/theme/preferences.js';

const ThemeContext = createContext(null);

const systemQuery = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null);

/**
 * Applies the theme (`data-theme`) and the motion preference (`html.rm`) to `<html>`.
 * Source order: a change made this session > the server profile > the localStorage shortcut used for the
 * first paint. The profile is persisted by Settings (`PATCH /api/profile`); this provider mirrors it
 * to localStorage (`learnish.theme`, `learnish.motion`) so `public/theme-init.js` can paint correctly.
 * Must sit inside `ApiProvider` and `QueryClientProvider`.
 */
export function ThemeProvider({ children }) {
  const profile = useProfile({ retry: false });
  const [override, setOverride] = useState({});
  const [systemReduces, setSystemReduces] = useState(() => Boolean(systemQuery()?.matches));

  const theme = override.theme ?? profile.data?.theme ?? readStoredPreference(THEME_KEY, THEME_VALUES);
  const motion = override.motion ?? profile.data?.motion ?? readStoredPreference(MOTION_KEY, MOTION_VALUES);
  const reducedMotion = shouldReduceMotion(motion, systemReduces);

  useEffect(() => {
    const query = systemQuery();
    if (!query) return undefined;
    const onChange = (event) => setSystemReduces(event.matches);
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    applyTheme(theme);
    writeStoredPreference(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    applyMotion(motion, systemReduces);
    writeStoredPreference(MOTION_KEY, motion);
  }, [motion, systemReduces]);

  const setTheme = useCallback((value) => setOverride((o) => ({ ...o, theme: value })), []);
  const setMotion = useCallback((value) => setOverride((o) => ({ ...o, motion: value })), []);

  const value = useMemo(() => ({ theme, motion, reducedMotion, setTheme, setMotion }), [theme, motion, reducedMotion, setTheme, setMotion]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * Theme and motion state: `{ theme, motion, reducedMotion, setTheme, setMotion }`.
 * `setTheme`/`setMotion` apply immediately; persist with `updateProfile` from the caller.
 */
export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme() must be used inside <ThemeProvider>');
  return value;
}

/** True when animations must be reduced (profile preference or system setting). */
export function useReducedMotion() {
  return useTheme().reducedMotion;
}
