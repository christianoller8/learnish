import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useApi } from '../lib/api/ApiProvider.jsx';
import { useProfile } from '../lib/query/hooks.js';
import { qk } from '../lib/query/keys.js';
import { toast } from '../lib/toast/store.js';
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
  const api = useApi();
  const queryClient = useQueryClient();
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

  // Applies at once, then persists to the profile; a failure keeps the local choice and says so.
  const persist = useCallback(
    (patch) => {
      setOverride((o) => ({ ...o, ...patch }));
      api
        .updateProfile(patch)
        .then((saved) => queryClient.setQueryData(qk.profile, saved))
        .catch(() => toast({ kind: 'error', title: 'No se ha guardado el cambio', body: 'El servidor no responde. Se aplica solo en este navegador.', key: 'theme-save' }));
    },
    [api, queryClient],
  );
  const setTheme = useCallback((value) => persist({ theme: value }), [persist]);
  const setMotion = useCallback((value) => persist({ motion: value }), [persist]);

  const value = useMemo(() => ({ theme, motion, reducedMotion, setTheme, setMotion }), [theme, motion, reducedMotion, setTheme, setMotion]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * Theme and motion state: `{ theme, motion, reducedMotion, setTheme, setMotion }`.
 * `setTheme`/`setMotion` apply immediately and persist to the profile (`PATCH /api/profile`).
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
