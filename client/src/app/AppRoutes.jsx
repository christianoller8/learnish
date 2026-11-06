import { Suspense, useEffect } from 'react';
import { Route, Switch, useLocation } from 'wouter';
import { buildRegistry, matchRegistry } from '../lib/router/registry.js';
import { navigate } from '../lib/router/hashLocation.js';
import { useProfile } from '../lib/query/hooks.js';
import { AppShell } from './AppShell.jsx';
import { CommandPalette } from './CommandPalette.jsx';
import { ErrorBoundary } from './ErrorBoundary.jsx';
import { NotFoundPage, PageFallback } from './StatusPages.jsx';
import { withPlanned } from './plannedRoutes.js';

/** Every `features/<name>/routes.js` (eager: only the route table, pages are lazy). */
const modules = import.meta.glob('../features/*/routes.js', { eager: true });

/** The full route registry, most specific first. Exported for tests and the command palette. */
export const registry = withPlanned(buildRegistry(modules));

/** First launch: send to /welcome until onboarding is done. */
function useOnboardingRedirect(path) {
  const profile = useProfile({ retry: false });
  useEffect(() => {
    if (profile.data && profile.data.onboardingDone === false && path !== '/welcome') navigate('/welcome', { replace: true });
  }, [profile.data, path]);
}

/**
 * Picks the shell layout from the matching route and renders it inside `Switch` with `Suspense` and an
 * `ErrorBoundary` per route. Unknown paths show the 404 page.
 */
export function AppRoutes() {
  const [path] = useLocation();
  const match = matchRegistry(registry, path);
  useOnboardingRedirect(path);

  return (
    <AppShell layout={match?.route.layout ?? 'default'} title={match ? match.route.titleEs : 'Página no encontrada'} palette={<CommandPalette />}>
      <ErrorBoundary resetKeys={[path]}>
        <Suspense fallback={<PageFallback />}>
          <Switch>
            {registry.map((route) => (
              <Route key={route.path} path={route.path} component={route.component} />
            ))}
            <Route component={NotFoundPage} />
          </Switch>
        </Suspense>
      </ErrorBoundary>
    </AppShell>
  );
}
