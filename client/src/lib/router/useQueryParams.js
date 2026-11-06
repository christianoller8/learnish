import { useCallback, useMemo } from 'react';
import { useLocation, useSearch } from 'wouter';
import { buildHref, navigate } from './hashLocation.js';

/**
 * Reads and updates the query params that live inside the hash (`#/practice/task/x?mode=review`).
 * Returns `[params, setParams]`: `params` is a `URLSearchParams`; `setParams({ mode: 'review', return: null })`
 * merges into the current params (null/undefined/'' removes a key) and navigates (`{ replace: true }` by default
 * for param changes so Back does not step through filters).
 */
export function useQueryParams() {
  const search = useSearch();
  const [path] = useLocation();
  const params = useMemo(() => new URLSearchParams(search), [search]);

  const setParams = useCallback(
    (patch, { replace = true } = {}) => {
      const next = Object.fromEntries(new URLSearchParams(search));
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === undefined || value === '') delete next[key];
        else next[key] = value;
      }
      navigate(buildHref(path, next), { replace });
    },
    [search, path],
  );

  return /** @type {const} */ ([params, setParams]);
}
