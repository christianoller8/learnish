import { describe, expect, it } from 'vitest';
import { validateContent } from '../../src/content-schema/validate.js';
import { codes, edited } from './helpers.js';

const P2 = 'tasks/rue/rue-p2-001.json';
const duplicates = (answers) => codes(validateContent(edited(P2, (d) => { d.questions[0].answers = answers; })).errors, P2).includes('duplicate-answers');

describe('validateContent: leading clitics', () => {
  it('treats a leading clitic and its full form as duplicates', () => {
    expect(duplicates(["'s never flown", 'has never flown'])).toBe(true);
    expect(duplicates(["'d better see", 'had better see'])).toBe(true);
    expect(duplicates(['’d better see', 'had better see'])).toBe(true);
    expect(duplicates(["'s never flown", 'is never flown'])).toBe(true);
  });

  it('keeps different full forms apart', () => {
    expect(duplicates(['has', 'was'])).toBe(false);
    expect(duplicates(["she's", 'was'])).toBe(false);
  });
});
