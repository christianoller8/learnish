import { useSyncExternalStore } from 'react';

/**
 * Subscribes to a media query: `const wide = useMediaQuery('(min-width: 1280px)')`.
 * Server snapshot (and environments without matchMedia) is `false`.
 * @param {string} query
 */
export function useMediaQuery(query) {
  const subscribe = (callback) => {
    const list = window.matchMedia?.(query);
    list?.addEventListener?.('change', callback);
    return () => list?.removeEventListener?.('change', callback);
  };
  const getSnapshot = () => Boolean(window.matchMedia?.(query).matches);
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
