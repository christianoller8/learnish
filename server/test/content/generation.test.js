// toGenerationSchema and GENERATION_RUBRICS (MEJORAS R18): the structured-output schema Claude fills in.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import { describe, expect, it } from 'vitest';
import { sampleDraft } from '../../src/adapters/anthropic/fake-drafts.js';
import { GENERATION_RUBRICS, GENERATION_TYPES, toGenerationSchema } from '../../src/content-schema/generation.js';

const FORBIDDEN = ['minLength', 'maxLength', 'minimum', 'maximum', 'minItems', 'maxItems', 'uniqueItems', 'pattern', '$id', '$schema', 'title', '$ref', 'definitions', 'const', 'format'];
const SERVER_FIELDS = ['schemaVersion', 'examFormat', 'id', 'type', 'pool', 'difficulty', 'instructions', 'instructionsEs'];
const CURATED = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'content', 'tasks', 'rue');

/** Every schema node (not the `properties` map itself, where `title` is a field name and not a keyword). */
function* nodes(node) {
  yield node;
  for (const child of Object.values(node.properties ?? {})) yield* nodes(child);
  if (node.items) yield* nodes(node.items);
}

describe('GENERATION_TYPES', () => {
  it('lists the five generable parts in order', () => {
    expect(GENERATION_TYPES).toEqual(['rue.p1', 'rue.p2', 'rue.p3', 'rue.p4', 'rue.p5']);
  });
});

describe.each(GENERATION_TYPES)('toGenerationSchema(%s)', (type) => {
  const schema = toGenerationSchema(type);

  it('compiles under strict Ajv', () => {
    expect(() => new Ajv({ strict: true }).compile(schema)).not.toThrow();
  });

  it('uses none of the keywords structured output rejects', () => {
    for (const node of nodes(schema)) {
      for (const keyword of FORBIDDEN) expect(Object.keys(node), `${keyword} in ${JSON.stringify(node).slice(0, 80)}`).not.toContain(keyword);
    }
  });

  it('leaves out the fields the server fills in', () => {
    for (const field of SERVER_FIELDS) expect(schema.properties).not.toHaveProperty(field);
    expect(Object.keys(schema.properties)).toEqual(expect.arrayContaining(['title', 'tags', 'questions']));
  });

  it('closes every object and lists all its properties as required', () => {
    const objects = [...nodes(schema)].filter((node) => node.type === 'object');
    expect(objects.length).toBeGreaterThan(1);
    for (const node of objects) {
      expect(node.additionalProperties).toBe(false);
      expect([...node.required].sort()).toEqual(Object.keys(node.properties).sort());
    }
  });

  it('drops the optional example and the optional question tags', () => {
    expect(schema.properties).not.toHaveProperty('example');
    expect(schema.properties.questions.items.properties).not.toHaveProperty('tags');
  });

  it('keeps the tags of the task', () => {
    expect(schema.properties.tags).toMatchObject({ type: 'array', items: { type: 'string' } });
  });

  it('does not share nodes with the source schemas (a second call is independent)', () => {
    schema.properties.title.type = 'changed';
    expect(toGenerationSchema(type).properties.title.type).toBe('string');
    schema.properties.title.type = 'string';
  });
});

describe.each(GENERATION_TYPES)('the sample draft of %s', (type) => {
  it('fits the schema Claude is given', () => {
    const validate = new Ajv({ strict: true }).compile(toGenerationSchema(type));
    expect(validate(sampleDraft(type)), JSON.stringify(validate.errors)).toBe(true);
  });
});

describe('toGenerationSchema: per-type details', () => {
  it('turns the choice answers into an enum', () => {
    expect(toGenerationSchema('rue.p1').properties.questions.items.properties.answer).toEqual({ type: 'integer', enum: [0, 1, 2, 3] });
    expect(toGenerationSchema('rue.p5').properties.questions.items.properties.answer).toEqual({ type: 'integer', enum: [0, 1, 2, 3] });
  });

  it('requires the chunks of every Part 4 question', () => {
    const items = toGenerationSchema('rue.p4').properties.questions.items;
    expect(items.required).toContain('chunks');
    expect(items.properties.chunks).toMatchObject({ type: 'array', items: { type: 'array', items: { type: 'string' } } });
  });

  it('keeps the text type of Part 5 and its evidence', () => {
    const schema = toGenerationSchema('rue.p5');
    expect(schema.properties.textType.enum).toContain('article');
    expect(schema.properties.questions.items.required).toContain('evidence');
  });

  it('keeps the stem of Part 3 and the keyword of Part 4 as plain strings', () => {
    expect(toGenerationSchema('rue.p3').properties.questions.items.properties.stem).toEqual({ type: 'string' });
    expect(toGenerationSchema('rue.p4').properties.questions.items.properties.keyword).toEqual({ type: 'string' });
  });

  it('rejects types it cannot generate', () => {
    expect(() => toGenerationSchema('rue.p6')).toThrow(/rue\.p6/);
    expect(() => toGenerationSchema('writing.p1')).toThrow();
  });
});

describe('GENERATION_RUBRICS', () => {
  it('has a rubric in English and a hint in Spanish for each type', () => {
    expect(Object.keys(GENERATION_RUBRICS)).toEqual(GENERATION_TYPES);
    for (const rubric of Object.values(GENERATION_RUBRICS)) {
      expect(rubric.instructions).toMatch(/^[A-Z]/);
      expect(rubric.instructionsEs.length).toBeGreaterThan(20);
    }
  });

  it.each(['rue.p1', 'rue.p2', 'rue.p3', 'rue.p4'])('%s is the one of the first curated task', (type) => {
    const curated = JSON.parse(readFileSync(join(CURATED, `rue-p${type.slice(-1)}-001.json`), 'utf8'));
    expect(GENERATION_RUBRICS[type]).toEqual({ instructions: curated.instructions, instructionsEs: curated.instructionsEs });
  });

  it('rue.p5 keeps the curated wording without naming the curated article', () => {
    const curated = JSON.parse(readFileSync(join(CURATED, 'rue-p5-001.json'), 'utf8'));
    expect(GENERATION_RUBRICS['rue.p5'].instructionsEs).toBe(curated.instructionsEs);
    expect(GENERATION_RUBRICS['rue.p5'].instructions).toMatch(/^You are going to read an? /);
    expect(GENERATION_RUBRICS['rue.p5'].instructions).toContain('For questions 1–6, choose the answer (A, B, C or D)');
    expect(GENERATION_RUBRICS['rue.p5'].instructions).not.toMatch(/island|Skerra/i);
  });
});
