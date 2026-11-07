// Assembly of the author JSON of a generated task (MEJORAS R18). Pure: no I/O, no clock.
import { GENERATION_RUBRICS, GENERATION_TYPES } from '../content-schema/generation.js';
import { typeSlug } from '../content-schema/util.js';

export const AI_TAG = 'ai-generated';
const MAX_TAGS = 7;
const MAX_TAG_LENGTH = 40;
const MAX_TITLE = 80;
const MIN_TITLE = 3;
const FALLBACK_TITLE = 'Generated exercise';
const MAX_SEQUENCE = 9999;
/** Fields the server owns: whatever Claude wrote there is ignored. */
const SERVER_KEYS = new Set(['schemaVersion', 'examFormat', 'id', 'type', 'pool', 'title', 'difficulty', 'tags', 'instructions', 'instructionsEs']);

function assertType(type) {
  if (!GENERATION_TYPES.includes(type)) throw new Error(`Cannot generate "${type}"; expected one of ${GENERATION_TYPES.join(', ')}`);
}

/**
 * `rue.p2`, 7 -> `rue-p2-ai-0007`. The prefix satisfies the `id-prefix` rule of the validator and the
 * number is the monotonic counter of the repository.
 * @param {string} type
 * @param {number} sequence
 */
export function generatedId(type, sequence) {
  assertType(type);
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > MAX_SEQUENCE) throw new RangeError(`The generated sequence must be an integer from 1 to ${MAX_SEQUENCE}; got ${sequence}`);
  return `${typeSlug(type)}-ai-${String(sequence).padStart(4, '0')}`;
}

/** Path of a generated task for the content validator (the file name must be its id). */
export const generatedPath = (id) => `tasks/rue/${id}.json`;

/** Kebab-case tags, no duplicates, at most 7 of Claude's plus `ai-generated` at the end. */
export function cleanTags(tags) {
  const seen = new Set([AI_TAG]);
  const out = [];
  for (const raw of Array.isArray(tags) ? tags : []) {
    if (typeof raw !== 'string') continue;
    const tag = raw
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, MAX_TAG_LENGTH)
      .replace(/-+$/, '');
    if (tag === '' || seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
    if (out.length === MAX_TAGS) break;
  }
  return [...out, AI_TAG];
}

/** Single-line title of at most 80 characters, cut on a word boundary when there is one. */
export function cleanTitle(title) {
  const text = typeof title === 'string' ? title.replace(/\s+/g, ' ').trim() : '';
  if (text.length < MIN_TITLE) return FALLBACK_TITLE;
  if (text.length <= MAX_TITLE) return text;
  const cut = text.slice(0, MAX_TITLE);
  const space = cut.lastIndexOf(' ');
  return (space > MAX_TITLE / 2 ? cut.slice(0, space) : cut).trimEnd();
}

/**
 * Completes Claude's draft with what the server owns, in the field order of the curated files.
 * Questions are renumbered 1..n so a slip in `n` does not cost a repair call.
 * @param {{ type: string, id: string, difficulty: 1|2|3, draft: object }} input
 * @returns {object} the author JSON, ready for `validateContent`
 */
export function assembleTask({ type, id, difficulty, draft }) {
  assertType(type);
  if (draft === null || typeof draft !== 'object' || Array.isArray(draft)) throw new TypeError('The draft must be an object');
  const rubric = GENERATION_RUBRICS[type];
  const body = Object.fromEntries(Object.entries(draft).filter(([key]) => !SERVER_KEYS.has(key)));
  if (Array.isArray(body.questions)) body.questions = body.questions.map((question, index) => ({ ...question, n: index + 1 }));
  return {
    schemaVersion: 1,
    examFormat: 'fce-2015',
    id,
    type,
    pool: 'practice',
    title: cleanTitle(draft.title),
    difficulty,
    tags: cleanTags(draft.tags),
    instructions: rubric.instructions,
    instructionsEs: rubric.instructionsEs,
    ...body,
  };
}
