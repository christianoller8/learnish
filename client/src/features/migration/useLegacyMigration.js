import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { celebrationBus } from '../../lib/celebrations/bus.js';
import { qk } from '../../lib/query/keys.js';
import { runLegacyMigration } from './legacy.js';

/**
 * Runs the one-time import of the v1 `localStorage` state on app start, in whatever origin the app is
 * served from (the dev origin http://localhost:5173 holds the old data; production uses the server bridge).
 * Afterwards it refreshes the queries that the import changes. Mounted once by `App`.
 */
export function useLegacyMigration() {
  const api = useApi();
  const queryClient = useQueryClient();
  useEffect(() => {
    let cancelled = false;
    runLegacyMigration({ api }).then((result) => {
      if (cancelled || !result.ran) return;
      for (const queryKey of [qk.profile, qk.gamification, qk.plan.today, qk.progress.all, qk.migration.legacy]) {
        queryClient.invalidateQueries({ queryKey });
      }
      celebrationBus.celebrate(result.rewards);
    });
    return () => {
      cancelled = true;
    };
  }, [api, queryClient]);
}
