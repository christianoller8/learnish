import { describe, expect, it } from 'vitest';
import { hasKeyword, isTextMatch, kwtWordCount, normalize, variants } from '../../src/domain/text.js';

describe('leading clitics (attached to the word before the gap)', () => {
  it.each([
    ["'s never flown", 'has never flown'],
    ["'s never flown", 'is never flown'],
    ["'d better see", 'had better see'],
    ["'d better see", 'would better see'],
    ["'ll be late", 'will be late'],
    ["'ve never seen", 'have never seen'],
    ["'re leaving", 'are leaving'],
    ["'m ready", 'am ready'],
  ])('%s matches %s', (typed, accepted) => {
    expect(isTextMatch(typed, [accepted])).toBe(true);
    expect(isTextMatch(accepted, [typed])).toBe(true);
  });

  it('works with the curly apostrophe', () => {
    expect(isTextMatch('’s never flown', ['has never flown'])).toBe(true);
    expect(isTextMatch('’d better see', ['had better see'])).toBe(true);
    expect(isTextMatch('’ll be late', ['will be late'])).toBe(true);
    expect(isTextMatch('’ve never seen', ['have never seen'])).toBe(true);
    expect(isTextMatch('’re leaving', ['are leaving'])).toBe(true);
    expect(isTextMatch('’m ready', ['am ready'])).toBe(true);
  });

  it('does not match a different word', () => {
    expect(isTextMatch("'s never flown", ['was never flown'])).toBe(false);
    expect(isTextMatch("'d better see", ['did better see'])).toBe(false);
  });

  it('keeps the ambiguous clitic as its own token in normalize', () => {
    expect(normalize("'s never flown")).toBe("'s never flown");
    expect(normalize("'d better")).toBe("'d better");
    expect(normalize("'ll be late")).toBe('will be late');
  });

  it('still strips quotes around words', () => {
    expect(normalize("'sorry'")).toBe('sorry');
    expect(normalize("'Sam said'")).toBe('sam said');
    expect(normalize("'dogs'")).toBe('dogs');
  });

  it('expands a lone clitic token in variants', () => {
    expect(new Set(variants("'s never flown"))).toEqual(new Set(['has never flown', 'is never flown']));
    expect(new Set(variants("'d better"))).toEqual(new Set(['had better', 'would better']));
  });

  it('counts a leading clitic as one word', () => {
    expect(kwtWordCount("'s never flown")).toBe(3);
    expect(kwtWordCount("'d better see")).toBe(3);
    expect(kwtWordCount("she's never flown")).toBe(4);
  });

  it('finds key words through a leading clitic', () => {
    expect(hasKeyword("'s never flown", 'HAS')).toBe(true);
    expect(hasKeyword("'d better see", 'HAD')).toBe(true);
    expect(hasKeyword("'s never flown", 'WAS')).toBe(false);
  });
});
