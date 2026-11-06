import { useMutation, useQueryClient } from '@tanstack/react-query';
import { celebrationBus } from '../celebrations/bus.js';
import { REWARD_INVALIDATIONS } from './keys.js';

/**
 * `useMutation` for endpoints that return `rewards` (ARCHITECTURE §8.6). On success it:
 *  1. calls `celebrate(data.rewards)` (XP flight, sticker, badges, goal, streak, level-up), and
 *  2. invalidates gamification, album, progress, today's plan and the review summary.
 * Then your own `onSuccess` runs. Failed mutations do neither.
 *
 * Extra options (besides the usual `useMutation` ones):
 *  - `perfect(data, variables) => boolean`: mark an all-correct first-attempt task (>= 6 questions) for the small confetti burst.
 *  - `origin`: where the "+N XP" chip starts flying from (`{x,y}`, an element or a function returning one).
 *  - `extraInvalidate`: more query keys to invalidate (e.g. `[qk.task(id)]`).
 *
 * @template TData, TVariables
 * @param {(variables: TVariables) => Promise<TData>} mutationFn
 * @param {import('@tanstack/react-query').UseMutationOptions<TData, Error, TVariables> & {
 *   perfect?: (data: TData, variables: TVariables) => boolean,
 *   origin?: import('../celebrations/bus.js').Origin,
 *   extraInvalidate?: unknown[][],
 * }} [options]
 */
export function useRewardingMutation(mutationFn, options = {}) {
  const queryClient = useQueryClient();
  const { perfect, origin, extraInvalidate = [], onSuccess, ...rest } = options;
  return useMutation({
    ...rest,
    mutationFn,
    onSuccess: async (data, variables, ...args) => {
      const rewards = /** @type {any} */ (data)?.rewards;
      celebrationBus.celebrate(rewards, { perfect: perfect ? Boolean(perfect(data, variables)) : false, origin });
      await Promise.all([...REWARD_INVALIDATIONS, ...extraInvalidate].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      return onSuccess?.(data, variables, ...args);
    },
  });
}
