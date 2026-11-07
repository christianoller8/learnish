import { describe, expect, it } from 'vitest';
import { correctQuery, correctToken, maxDistanceFor, normalizeToken, osaDistance } from '../../src/domain/fuzzy.js';

const terms = (...entries) => entries.map(([term, docs = 1]) => ({ term, docs }));

describe('normalizeToken', () => {
  it('lowercases and strips diacritics', () => {
    expect(normalizeToken('Condicionáles')).toBe('condicionales');
    expect(normalizeToken('CAFÉ')).toBe('cafe');
    expect(normalizeToken('Niño')).toBe('nino');
  });
});

describe('osaDistance', () => {
  it.each([
    ['', '', 0],
    ['abc', 'abc', 0],
    ['abc', '', 3],
    ['', 'abc', 3],
    ['condicinales', 'condicionales', 1], // insertion
    ['conditionals', 'conditional', 1], // deletion
    ['reciept', 'receipt', 1], // transposition counts as one
    ['recieve', 'receive', 1],
    ['speling', 'spelling', 1],
    ['grammer', 'grammar', 1], // substitution
    ['ca', 'abc', 3], // OSA, not full Damerau-Levenshtein (which would be 2)
    ['kitten', 'sitting', 3],
  ])('%s vs %s = %s', (a, b, expected) => {
    expect(osaDistance(a, b)).toBe(expected);
    expect(osaDistance(b, a)).toBe(expected);
  });
});

describe('maxDistanceFor', () => {
  it('is 1 for 4-5 letters and 2 from 6 letters', () => {
    expect(maxDistanceFor(4)).toBe(1);
    expect(maxDistanceFor(5)).toBe(1);
    expect(maxDistanceFor(6)).toBe(2);
    expect(maxDistanceFor(12)).toBe(2);
  });
});

describe('correctToken', () => {
  const vocabulary = terms(['condicionales', 3], ['conditional', 5], ['grammar', 9], ['wish', 2], ['phrasal', 4]);

  it('fixes a typo within the allowed distance', () => {
    expect(correctToken('condicinales', vocabulary)).toBe('condicionales');
    expect(correctToken('grammer', vocabulary)).toBe('grammar');
  });

  it('leaves tokens shorter than 4 letters alone', () => {
    expect(correctToken('wis', vocabulary)).toBe('wis');
    expect(correctToken('gra', vocabulary)).toBe('gra');
  });

  it('leaves a token alone when some term starts with it (it is a prefix search)', () => {
    expect(correctToken('condic', vocabulary)).toBe('condic');
    expect(correctToken('gramm', terms(['grammar']))).toBe('gramm');
  });

  it('leaves a token alone when nothing is close enough', () => {
    expect(correctToken('xyzq', vocabulary)).toBe('xyzq');
    expect(correctToken('grammatica', vocabulary)).toBe('grammatica'); // distance 3 > 2
  });

  it('does not correct numbers', () => {
    expect(correctToken('1234', terms(['1235']))).toBe('1234');
  });

  it('allows distance 1 for 4-5 letters but not 2', () => {
    expect(correctToken('wihs', terms(['wish']))).toBe('wish'); // transposition = 1
    expect(correctToken('wsxh', terms(['wish']))).toBe('wsxh');
    expect(correctToken('phrsl', terms(['phrasal']))).toBe('phrsl'); // distance 2 with 5 letters
  });

  it('prefers the smallest distance, then more documents, then alphabetical order', () => {
    expect(correctToken('bokks', terms(['books', 1], ['boxxs', 50]))).toBe('books'); // 1 beats 2 even with fewer documents
    expect(correctToken('plant', terms(['plans', 2], ['plank', 7]))).toBe('plank'); // same distance: more docs wins
    expect(correctToken('plant', terms(['plank', 3], ['plans', 3]))).toBe('plank'); // tie: alphabetical
  });

  it('compares without diacritics', () => {
    expect(correctToken('condicinales', terms(['condicionáles']))).toBe('condicionales');
  });

  it('returns the normalized term form, not the user text', () => {
    expect(correctToken('Grammer', vocabulary)).toBe('grammar');
  });
});

describe('correctQuery', () => {
  const vocabulary = terms(['condicionales', 3], ['teoria', 4], ['grammar', 9]);

  it('corrects each token and reports the corrected query', () => {
    expect(correctQuery('condicinales', vocabulary)).toEqual({ query: 'condicionales', changed: true });
    expect(correctQuery('Teoria condicinales', vocabulary)).toEqual({ query: 'teoria condicionales', changed: true });
  });

  it('reports no change when no token moved', () => {
    expect(correctQuery('xyzq', vocabulary)).toEqual({ query: null, changed: false });
    expect(correctQuery('grammar', vocabulary)).toEqual({ query: null, changed: false });
  });

  it('ignores punctuation between tokens', () => {
    expect(correctQuery('"condicinales", teoria!', vocabulary)).toEqual({ query: 'condicionales teoria', changed: true });
  });

  it('works with an empty vocabulary or an empty query', () => {
    expect(correctQuery('condicinales', [])).toEqual({ query: null, changed: false });
    expect(correctQuery('   ', vocabulary)).toEqual({ query: null, changed: false });
  });
});

describe('correctToken: the vocabulary is prepared once', () => {
  it('normalizes each term of the same array one time, however many tokens are corrected', () => {
    let reads = 0;
    const vocabulary = ['condicionales', 'conditionals'].map((term) => ({ get term() { reads += 1; return term; }, docs: 1 }));
    expect(correctQuery('condicinales conditinals', vocabulary).query).toBe('condicionales conditionals');
    expect(correctQuery('condicinalez', vocabulary).changed).toBe(true);
    expect(reads).toBe(2);
  });
});
