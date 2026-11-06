import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { qk } from '../../lib/query/keys.js';

/** The derived sticker album (`GET /api/album`, ARCHITECTURE §6.14). */
export function useAlbum(options) {
  const api = useApi();
  return useQuery({ queryKey: qk.album, queryFn: ({ signal }) => api.getAlbum({ signal }), ...options });
}

/** Latest XP ledger movements (`GET /api/xp/events`). */
export function useXpEvents(limit = 15, options) {
  const api = useApi();
  return useQuery({ queryKey: qk.xpEvents(limit), queryFn: ({ signal }) => api.listXpEvents({ limit }, { signal }), ...options });
}
