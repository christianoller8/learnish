import { describe, expect, it } from 'vitest';
import { nextSegmentIndex, tabStopIndex } from './segmented.js';

describe('tabStopIndex', () => {
  it('is the selected option', () => {
    expect(tabStopIndex(2, 4)).toBe(2);
  });
  it('is the first option when nothing is selected (empty or unknown value)', () => {
    expect(tabStopIndex(-1, 4)).toBe(0);
  });
  it('is -1 only when there are no options', () => {
    expect(tabStopIndex(-1, 0)).toBe(-1);
  });
});

describe('nextSegmentIndex', () => {
  it('moves with the arrows and wraps', () => {
    expect(nextSegmentIndex('ArrowRight', 1, 4)).toBe(2);
    expect(nextSegmentIndex('ArrowDown', 3, 4)).toBe(0);
    expect(nextSegmentIndex('ArrowLeft', 2, 4)).toBe(1);
    expect(nextSegmentIndex('ArrowUp', 0, 4)).toBe(3);
  });

  it('from no selection, forward arrows go to the first and backward arrows to the last', () => {
    expect(nextSegmentIndex('ArrowRight', -1, 4)).toBe(0);
    expect(nextSegmentIndex('ArrowDown', -1, 4)).toBe(0);
    expect(nextSegmentIndex('ArrowLeft', -1, 4)).toBe(3);
    expect(nextSegmentIndex('ArrowUp', -1, 4)).toBe(3);
  });

  it('Home and End go to the first and last option', () => {
    expect(nextSegmentIndex('Home', 2, 4)).toBe(0);
    expect(nextSegmentIndex('End', 1, 4)).toBe(3);
    expect(nextSegmentIndex('Home', -1, 4)).toBe(0);
    expect(nextSegmentIndex('End', -1, 4)).toBe(3);
  });

  it('ignores other keys and empty groups', () => {
    expect(nextSegmentIndex('a', 1, 4)).toBe(-1);
    expect(nextSegmentIndex('ArrowRight', 0, 0)).toBe(-1);
  });
});
