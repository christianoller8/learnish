import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { qk } from '../../lib/query/keys.js';

/** Decks with their counts (`GET /api/vocab/decks`). */
export function useDecks(options) {
  const api = useApi();
  return useQuery({ queryKey: qk.vocab.decks, queryFn: ({ signal }) => api.listDecks({ signal }), ...options });
}

/**
 * Study queue: due cards first, then new ones up to the limit (`GET /api/vocab/queue`).
 * Kept fresh only on mount: the session owns its own copy so grading never reshuffles it.
 */
export function useVocabQueue({ deck, limit = 30, newLimit = 10 }, options) {
  const api = useApi();
  return useQuery({
    queryKey: qk.vocab.queue(deck, limit, newLimit),
    queryFn: ({ signal }) => api.getVocabQueue({ deck, limit, newLimit }, { signal }),
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    ...options,
  });
}

/** All cards of a deck with their schedule, used to open one card (`?card=`). */
export function useVocabCards(deck, options) {
  const api = useApi();
  return useQuery({ queryKey: qk.vocab.cards(deck), queryFn: ({ signal }) => api.listVocabCards({ deck }, { signal }), ...options });
}
