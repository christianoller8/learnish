// Typo correction against the vocabulary of the search index (MEJORAS R20). Pure.

/** NFKD, no combining marks, lowercase: the form the index and the query are compared in. */
export function normalizeToken(text) {
  return String(text).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Optimal string alignment (restricted Damerau-Levenshtein) distance: a transposition of neighbours costs 1. */
export function osaDistance(a, b) {
  const x = [...a];
  const y = [...b];
  if (x.length === 0) return y.length;
  if (y.length === 0) return x.length;
  const rows = Array.from({ length: x.length + 1 }, (_, i) => {
    const row = new Array(y.length + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= y.length; j += 1) rows[0][j] = j;
  for (let i = 1; i <= x.length; i += 1) {
    for (let j = 1; j <= y.length; j += 1) {
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && x[i - 1] === y[j - 2] && x[i - 2] === y[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }
  return rows[x.length][y.length];
}

/** Largest distance accepted for a token of this many letters. */
export const maxDistanceFor = (letters) => (letters >= 6 ? 2 : 1);

const MIN_LETTERS = 4;

/** Normalized candidates per vocabulary array: the service keeps one array per content hash, so each is prepared once. */
const prepared = new WeakMap();
function candidatesOf(vocabulary) {
  let candidates = prepared.get(vocabulary);
  if (!candidates) {
    candidates = vocabulary.map(({ term, docs }) => {
      const normalized = normalizeToken(term);
      return { term: normalized, docs, letters: [...normalized].length };
    });
    prepared.set(vocabulary, candidates);
  }
  return candidates;
}

/**
 * The closest vocabulary term for a token, or the token itself (normalized) when it needs no fix or has no candidate.
 * Smaller distance wins; then more documents; then alphabetical order. The vocabulary array is normalized once and
 * remembered by identity, so pass the same array for every query.
 * @param {string} token
 * @param {{ term: string, docs: number }[]} vocabulary
 */
export function correctToken(token, vocabulary) {
  const word = normalizeToken(token);
  const letters = [...word].length;
  if (letters < MIN_LETTERS || !/^\p{L}+$/u.test(word)) return word;

  const candidates = candidatesOf(vocabulary);
  if (candidates.some((c) => c.term.startsWith(word))) return word;

  const max = maxDistanceFor(letters);
  let best = null;
  for (const candidate of candidates) {
    if (Math.abs(candidate.letters - letters) > max) continue;
    const distance = osaDistance(word, candidate.term);
    if (distance > max) continue;
    if (
      best === null
      || distance < best.distance
      || (distance === best.distance && (candidate.docs > best.docs || (candidate.docs === best.docs && candidate.term < best.term)))
    ) {
      best = { term: candidate.term, docs: candidate.docs, distance };
    }
  }
  return best ? best.term : word;
}

/**
 * Corrects every token of a query. `query` is the corrected text (tokens joined by one space) or null when nothing changed.
 * @param {string} query
 * @param {{ term: string, docs: number }[]} vocabulary
 * @returns {{ query: string | null, changed: boolean }}
 */
export function correctQuery(query, vocabulary) {
  const tokens = String(query).match(/[\p{L}\p{N}]+/gu) ?? [];
  const original = tokens.map(normalizeToken);
  const corrected = tokens.map((token) => correctToken(token, vocabulary));
  const changed = corrected.some((token, i) => token !== original[i]);
  return { query: changed ? corrected.join(' ') : null, changed };
}
