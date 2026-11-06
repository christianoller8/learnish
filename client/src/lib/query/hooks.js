import { useQuery } from '@tanstack/react-query';
import { useApi } from '../api/ApiProvider.jsx';
import { qk } from './keys.js';

/** Shared read hooks used by the shell and settings. Features add their own next to their screens. */

/** Profile (`GET /api/profile`). */
export function useProfile(options) {
  const api = useApi();
  return useQuery({ queryKey: qk.profile, queryFn: ({ signal }) => api.getProfile({ signal }), ...options });
}

/** XP, level, badges, streak, daily goal and week (`GET /api/gamification`). */
export function useGamification(options) {
  const api = useApi();
  return useQuery({ queryKey: qk.gamification, queryFn: ({ signal }) => api.getGamification({ signal }), ...options });
}

/** Server health and content status (`GET /api/health`). */
export function useHealth(options) {
  const api = useApi();
  return useQuery({ queryKey: qk.health, queryFn: ({ signal }) => api.getHealth({ signal }), ...options });
}

/** AI key settings (`GET /api/settings/ai`). */
export function useAiSettings(options) {
  const api = useApi();
  return useQuery({ queryKey: qk.settings.ai, queryFn: ({ signal }) => api.getAiSettings({ signal }), ...options });
}
