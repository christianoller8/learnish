// Assembly of the author JSON of a generated task (MEJORAS R18): id, tags, title, rubric and question numbers.
import { describe, expect, it } from 'vitest';
import { sampleDraft } from '../../src/adapters/anthropic/fake-drafts.js';
import { GENERATION_RUBRICS, GENERATION_TYPES } from '../../src/content-schema/generation.js';
import { validateContent } from '../../src/content-schema/validate.js';
import { assembleTask, cleanTags, cleanTitle, generatedId, generatedPath } from '../../src/domain/generation.js';

describe('generatedId', () => {
  it('pads the counter to four digits after the type slug', () => {
    expect(generatedId('rue.p2', 7)).toBe('rue-p2-ai-0007');
    expect(generatedId('rue.p5', 1)).toBe('rue-p5-ai-0001');
    expect(generatedId('rue.p1', 9999)).toBe('rue-p1-ai-9999');
  });

  it('refuses numbers the route pattern cannot carry', () => {
    expect(() => generatedId('rue.p2', 0)).toThrow(RangeError);
    expect(() => generatedId('rue.p2', 10_000)).toThrow(RangeError);
    expect(() => generatedId('rue.p2', 1.5)).toThrow(RangeError);
  });

  it('only knows the generable types', () => {
    expect(() => generatedId('rue.p6', 1)).toThrow(/rue\.p6/);
  });

  it('builds the path the validator expects', () => {
    expect(generatedPath('rue-p2-ai-0007')).toBe('tasks/rue/rue-p2-ai-0007.json');
  });
});

describe('cleanTags', () => {
  it('always ends with ai-generated and keeps valid tags in order', () => {
    expect(cleanTags(['linkers', 'travel'])).toEqual(['linkers', 'travel', 'ai-generated']);
    expect(cleanTags([])).toEqual(['ai-generated']);
    expect(cleanTags(undefined)).toEqual(['ai-generated']);
  });

  it('turns text into kebab-case and drops what cannot be a tag', () => {
    expect(cleanTags(['Word Formation', 'phrasal_verbs', '  idioms  ', '!!!', '', 'ñandú'])).toEqual(['word-formation', 'phrasal-verbs', 'idioms', 'nandu', 'ai-generated']);
  });

  it('removes duplicates, including a tag of its own', () => {
    expect(cleanTags(['travel', 'Travel', 'ai-generated'])).toEqual(['travel', 'ai-generated']);
  });

  it('keeps at most 7 tags plus the marker, and 40 characters each', () => {
    const many = Array.from({ length: 12 }, (_, i) => `tag-${i}`);
    const out = cleanTags(many);
    expect(out).toHaveLength(8);
    expect(out.at(-1)).toBe('ai-generated');
    expect(out.slice(0, 7)).toEqual(many.slice(0, 7));
    expect(cleanTags(['a'.repeat(60)])[0]).toHaveLength(40);
  });

  it('ignores values that are not strings', () => {
    expect(cleanTags([1, null, { a: 1 }, 'ok'])).toEqual(['ok', 'ai-generated']);
  });
});

describe('cleanTitle', () => {
  it('collapses whitespace and trims', () => {
    expect(cleanTitle('  A   day\nat the market ')).toBe('A day at the market');
  });

  it('cuts at 80 characters on a word boundary when it can', () => {
    const long = 'word '.repeat(30);
    const out = cleanTitle(long);
    expect(out.length).toBeLessThanOrEqual(80);
    expect(out.endsWith('word')).toBe(true);
    expect(cleanTitle('x'.repeat(100))).toHaveLength(80);
  });

  it('falls back to a neutral title when the text is too short', () => {
    expect(cleanTitle('')).toBe('Generated exercise');
    expect(cleanTitle('ab')).toBe('Generated exercise');
    expect(cleanTitle(undefined)).toBe('Generated exercise');
  });
});

describe.each(GENERATION_TYPES)('assembleTask(%s)', (type) => {
  const id = generatedId(type, 3);
  const draft = sampleDraft(type);
  const task = assembleTask({ type, id, difficulty: 3, draft });

  it('fills the fields of the server with the fixed rubric', () => {
    expect(task).toMatchObject({
      schemaVersion: 1,
      examFormat: 'fce-2015',
      id,
      type,
      pool: 'practice',
      difficulty: 3,
      instructions: GENERATION_RUBRICS[type].instructions,
      instructionsEs: GENERATION_RUBRICS[type].instructionsEs,
    });
  });

  it('writes the identity first, in the order of the curated files', () => {
    expect(Object.keys(task).slice(0, 10)).toEqual(['schemaVersion', 'examFormat', 'id', 'type', 'pool', 'title', 'difficulty', 'tags', 'instructions', 'instructionsEs']);
  });

  it('cleans tags and title', () => {
    expect(task.tags.at(-1)).toBe('ai-generated');
    expect(task.tags.length).toBeLessThanOrEqual(8);
    expect(task.title.length).toBeLessThanOrEqual(80);
  });

  it('passes the content validator without errors', () => {
    const { errors, valid } = validateContent([{ path: generatedPath(id), data: task }], { mode: 'partial' });
    expect(errors).toEqual([]);
    expect(valid).toHaveLength(1);
  });

  it('does not touch the draft', () => {
    expect(draft).toEqual(sampleDraft(type));
  });
});

describe('assembleTask: defensive behaviour', () => {
  const type = 'rue.p2';
  const id = generatedId(type, 1);

  it('numbers the questions from 1 whatever Claude wrote', () => {
    const draft = sampleDraft(type);
    draft.questions.forEach((q, i) => {
      q.n = 10 + i * 2;
    });
    expect(assembleTask({ type, id, difficulty: 2, draft }).questions.map((q) => q.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('ignores server fields that Claude added by mistake', () => {
    const draft = { ...sampleDraft(type), id: 'evil', pool: 'mock', type: 'rue.p1', difficulty: 1, instructions: 'x', schemaVersion: 9 };
    expect(assembleTask({ type, id, difficulty: 2, draft })).toMatchObject({ id, pool: 'practice', type, difficulty: 2, schemaVersion: 1 });
  });

  it('refuses a draft that is not an object or has no questions', () => {
    expect(() => assembleTask({ type, id, difficulty: 2, draft: null })).toThrow(TypeError);
    expect(() => assembleTask({ type, id, difficulty: 2, draft: 'text' })).toThrow(TypeError);
  });
});
