/**
 * Route registry (ARCHITECTURE §8.3). Every feature exports `routes` from `features/<name>/routes.js`:
 *
 *   export const routes = [
 *     { path: '/practice/task/:taskId', component: lazy(() => import('./TaskPlayerPage.jsx')),
 *       titleEs: 'Práctica', layout: 'focus' },
 *   ];
 *
 * `app/` discovers them with `import.meta.glob` over the feature route files (eager), so no
 * feature edits a shared file. `layout: 'focus'` hides the navigation (players, mock exam).
 *
 * @typedef {object} RouteDef
 * @property {string} path  wouter-style pattern with `:params`
 * @property {import('react').ComponentType<any>} component  usually `lazy(() => import(...))`
 * @property {string} [titleEs]  document title / mobile top bar title
 * @property {'default'|'focus'|'bare'} [layout]  "focus": rail compact, no top bar. "bare": no shell at all (/welcome)
 */

const isParam = (segment) => segment.startsWith(':');

/**
 * Specificity score: more static segments first, then more segments.
 * @param {string} path
 */
export function specificity(path) {
  const segments = path.split('/').filter(Boolean);
  const statics = segments.filter((s) => !isParam(s)).length;
  return statics * 100 + segments.length * 10 - segments.filter(isParam).length;
}

/**
 * Flattens the glob result into a sorted route list (most specific first).
 * @param {Record<string, { routes?: RouteDef[] }>} modules
 * @returns {RouteDef[]}
 */
export function buildRegistry(modules) {
  const seen = new Map();
  for (const [file, mod] of Object.entries(modules)) {
    for (const route of mod?.routes ?? []) {
      if (seen.has(route.path)) {
        console.warn(`[router] duplicate route ${route.path} in ${file}; ignoring it`);
        continue;
      }
      seen.set(route.path, route);
    }
  }
  return [...seen.values()].sort((a, b) => specificity(b.path) - specificity(a.path) || a.path.localeCompare(b.path));
}

/**
 * Matches a concrete path against the registry.
 * @param {RouteDef[]} registry
 * @param {string} path
 * @returns {{ route: RouteDef, params: Record<string, string> } | null}
 */
export function matchRegistry(registry, path) {
  const clean = path.replace(/\/+$/, '') || '/';
  for (const route of registry) {
    const names = [];
    const pattern = route.path
      .split('/')
      .map((segment) => {
        if (isParam(segment)) {
          names.push(segment.slice(1));
          return '([^/]+)';
        }
        return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      })
      .join('/');
    const match = new RegExp(`^${pattern || '/'}$`).exec(clean);
    if (match) {
      const params = {};
      names.forEach((name, i) => {
        params[name] = decodeURIComponent(match[i + 1]);
      });
      return { route, params };
    }
  }
  return null;
}
