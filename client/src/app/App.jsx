import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Router } from 'wouter';
import { IconSprite } from '../design/icons/Icon.jsx';
import { ApiProvider } from '../lib/api/ApiProvider.jsx';
import { createApiClient } from '../lib/api/client.js';
import { serverStatus } from '../lib/api/serverStatus.js';
import { celebrationBus } from '../lib/celebrations/bus.js';
import { CelebrationProvider } from '../lib/celebrations/CelebrationProvider.jsx';
import { createErrorReporter } from '../lib/errors/reporter.js';
import { createQueryClient } from '../lib/query/queryClient.js';
import { parseHash, useHashPath } from '../lib/router/hashLocation.js';
import { useDayChange } from '../lib/utils/useDayChange.js';
import { useLegacyMigration } from '../features/migration/useLegacyMigration.js';
import { AppRoutes } from './AppRoutes.jsx';
import { ErrorBoundary, ErrorReporterContext } from './ErrorBoundary.jsx';
import { ServerDownScreen } from './ServerDownScreen.jsx';
import { ThemeProvider } from './ThemeProvider.jsx';

/**
 * Builds the long-lived services. Tests and e2e mocks can pass their own `api` / `queryClient`.
 * @param {{ api?: import('../lib/api/client.js').ApiClient, queryClient?: import('@tanstack/react-query').QueryClient }} [overrides]
 */
export function createAppServices({ api, queryClient } = {}) {
  const client = api ?? createApiClient({ onNetworkError: serverStatus.reportDown, onReachable: serverStatus.reportUp });
  return {
    api: client,
    queryClient: queryClient ?? createQueryClient({ onNetworkError: serverStatus.reportDown }),
    reporter: createErrorReporter({ api: client, getRoute: () => parseHash().path }),
  };
}

/** Background behaviour that needs the providers: global error handlers, day change, legacy import. */
function AppEffects({ reporter }) {
  useEffect(() => reporter.install(window), [reporter]);
  useDayChange();
  useLegacyMigration();
  // Debug hook for E2E and visual checks: localStorage 'learnish.debug' = '1' exposes the celebration bus.
  useEffect(() => {
    try {
      if (localStorage.getItem('learnish.debug') === '1') window.__learnish = { celebrationBus };
    } catch {
      /* storage blocked */
    }
  }, []);
  return null;
}

/**
 * Root component. Provider order: error reporter, root ErrorBoundary, API client, TanStack Query, theme,
 * hash router, celebrations. `ServerDownScreen` covers everything while the server is unreachable.
 * @param {{ api?: import('../lib/api/client.js').ApiClient, queryClient?: import('@tanstack/react-query').QueryClient }} props
 */
export default function App({ api, queryClient }) {
  const [initial] = useState(() => createAppServices({ api, queryClient }));
  const reporterValue = useMemo(() => ({ report: initial.reporter.report }), [initial.reporter]);
  return (
    <ErrorReporterContext.Provider value={reporterValue}>
      <ErrorBoundary scope="app">
        <IconSprite />
        <ApiProvider client={initial.api}>
          <QueryClientProvider client={initial.queryClient}>
            <ThemeProvider>
              <Router hook={useHashPath} searchHook={useHashPath.searchHook}>
                <CelebrationProvider>
                  <AppEffects reporter={initial.reporter} />
                  <AppRoutes />
                  <ServerDownScreen />
                </CelebrationProvider>
              </Router>
            </ThemeProvider>
          </QueryClientProvider>
        </ApiProvider>
      </ErrorBoundary>
    </ErrorReporterContext.Provider>
  );
}
