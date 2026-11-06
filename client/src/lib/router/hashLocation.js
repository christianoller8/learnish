import { useSyncExternalStore } from 'react';

/**
 * Hash routing with the query string INSIDE the hash: `#/search?q=cond` (ARCHITECTURE §8.3).
 * wouter's stock `useHashLocation` would put the query in the real URL search, so the app brings its own
 * location hook. Use it as `<Router hook={useHashPath} searchHook={useHashPath.searchHook}>`.
 */

/**
 * @param {string} [hash]
 * @returns {{ path: string, search: string }}
 */
export function parseHash(hash = typeof location === 'undefined' ? '' : location.hash) {
  const raw = hash.replace(/^#/, '');
  const questionMark = raw.indexOf('?');
  const pathPart = questionMark === -1 ? raw : raw.slice(0, questionMark);
  const search = questionMark === -1 ? '' : raw.slice(questionMark + 1);
  return { path: `/${pathPart.replace(/^\/+/, '')}`, search };
}

/**
 * Builds `path?query` skipping undefined/null params.
 * @param {string} path
 * @param {Record<string, unknown>} [params]
 */
export function buildHref(path, params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `${path}?${text}` : path;
}

/**
 * Navigates to `to` (a path, optionally with `?query`). `replace` swaps the history entry.
 * @param {string} to
 * @param {{ replace?: boolean, state?: unknown }} [options]
 */
export function navigate(to, { replace = false, state = null } = {}) {
  const oldURL = location.href;
  const url = new URL(oldURL);
  url.search = '';
  url.hash = to.startsWith('/') ? to : `/${to}`;
  history[replace ? 'replaceState' : 'pushState'](state, '', url.href);
  const event = typeof HashChangeEvent !== 'undefined' ? new HashChangeEvent('hashchange', { oldURL, newURL: url.href }) : new Event('hashchange');
  dispatchEvent(event);
}

function subscribe(callback) {
  addEventListener('hashchange', callback);
  addEventListener('popstate', callback);
  return () => {
    removeEventListener('hashchange', callback);
    removeEventListener('popstate', callback);
  };
}

/** wouter location hook: `[path, navigate]`. */
export function useHashPath() {
  const path = useSyncExternalStore(subscribe, () => parseHash().path, () => '/');
  return [path, navigate];
}
useHashPath.hrefs = (href) => `#${href}`;
/** wouter search hook: the query string inside the hash (without `?`). */
useHashPath.searchHook = function useHashSearch() {
  return useSyncExternalStore(subscribe, () => parseHash().search, () => '');
};
