import { describe, expect, it } from 'vitest';
import { soundForResults } from './answerSound.js';

const right = { correct: true, partial: false };
const part = { correct: false, partial: true };
const wrong = { correct: false, partial: false };

describe('soundForResults', () => {
  it('maps one result to its own sound', () => {
    expect(soundForResults([right])).toBe('correct');
    expect(soundForResults([part])).toBe('partial');
    expect(soundForResults([wrong])).toBe('wrong');
  });

  it('plays a single sound for a batch checked at once', () => {
    expect(soundForResults([right, right, right])).toBe('correct');
    expect(soundForResults([wrong, wrong])).toBe('wrong');
    expect(soundForResults([right, wrong, right])).toBe('partial');
    expect(soundForResults([part, wrong])).toBe('partial');
  });

  it('is silent without results', () => {
    expect(soundForResults([])).toBeNull();
    expect(soundForResults(undefined)).toBeNull();
  });
});
