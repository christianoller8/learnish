import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { Router } from 'wouter';
import { ApiProvider } from '../../lib/api/ApiProvider.jsx';
import { createQueryClient } from '../../lib/query/queryClient.js';
import { useHashPath } from '../../lib/router/hashLocation.js';

/**
 * Renders a screen with an API double, a fresh query client and the hash router (tests of FE-LEARN screens).
 * @param {import('react').ReactElement} ui
 * @param {{ api?: Record<string, Function>, path?: string }} [options]
 */
export function renderWithApp(ui, { api = {}, path } = {}) {
  if (path) window.location.hash = `#${path}`;
  const queryClient = createQueryClient();
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <ApiProvider client={api}>
        <Router hook={useHashPath} searchHook={useHashPath.searchHook}>
          {ui}
        </Router>
      </ApiProvider>
    </QueryClientProvider>,
  );
  return { ...utils, queryClient };
}
