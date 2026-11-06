import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { qk } from '../../lib/query/keys.js';
import { toast } from '../../lib/toast/store.js';

/**
 * `PATCH /api/profile` as a mutation: stores the saved profile in the cache and shows the "Guardado" toast.
 * Errors stay on the mutation (`error`) so the field can show them underneath.
 * @param {{ toast?: boolean }} [options]
 */
export function useUpdateProfile({ toast: showToast = true } = {}) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch) => api.updateProfile(patch),
    onSuccess: (saved) => {
      queryClient.setQueryData(qk.profile, saved);
      if (showToast) toast({ kind: 'success', title: 'Guardado', key: 'saved', duration: 2200 });
    },
  });
}
