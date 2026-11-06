import { describe, expect, it } from 'vitest';
import { findEvidenceRanges, segmentParagraph } from './evidence.js';

describe('findEvidenceRanges', () => {
  const paragraphs = ['She walked to the station.  Nobody was  there.', 'The trains had stopped running.'];

  it('finds a quote inside one paragraph', () => {
    const ranges = findEvidenceRanges(paragraphs, 'The trains had stopped');
    expect(ranges).toEqual([{ paragraph: 1, start: 0, end: 22 }]);
  });

  it('normalizes whitespace on both sides', () => {
    const ranges = findEvidenceRanges(paragraphs, 'station. Nobody was there');
    expect(ranges).toEqual([{ paragraph: 0, start: 18, end: 45 }]);
    expect(paragraphs[0].slice(18, 45)).toBe('station.  Nobody was  there');
  });

  it('matches regardless of capitals and typographic quotes', () => {
    expect(findEvidenceRanges(['It’s a long way home.'], "it's a LONG way")).toEqual([{ paragraph: 0, start: 0, end: 15 }]);
  });

  it('spans several paragraphs and returns one range per paragraph', () => {
    const ranges = findEvidenceRanges(paragraphs, 'Nobody was there. The trains had stopped');
    expect(ranges).toEqual([
      { paragraph: 0, start: 28, end: 46 },
      { paragraph: 1, start: 0, end: 22 },
    ]);
  });

  it('returns nothing when the quote is missing, empty or not a string', () => {
    expect(findEvidenceRanges(paragraphs, 'The bus was late')).toEqual([]);
    expect(findEvidenceRanges(paragraphs, '   ')).toEqual([]);
    expect(findEvidenceRanges(paragraphs, undefined)).toEqual([]);
    expect(findEvidenceRanges([], 'x')).toEqual([]);
  });
});

describe('segmentParagraph', () => {
  it('returns the whole text when there are no marks', () => {
    expect(segmentParagraph('abcdef', [])).toEqual([{ text: 'abcdef', ids: [] }]);
  });

  it('cuts the text at the mark boundaries', () => {
    expect(segmentParagraph('abcdef', [{ id: 'a', start: 1, end: 3 }])).toEqual([
      { text: 'a', ids: [] },
      { text: 'bc', ids: ['a'] },
      { text: 'def', ids: [] },
    ]);
  });

  it('keeps overlapping marks on the shared part', () => {
    expect(
      segmentParagraph('abcdef', [
        { id: 'a', start: 0, end: 4 },
        { id: 'b', start: 2, end: 6 },
      ]),
    ).toEqual([
      { text: 'ab', ids: ['a'] },
      { text: 'cd', ids: ['a', 'b'] },
      { text: 'ef', ids: ['b'] },
    ]);
  });
});
