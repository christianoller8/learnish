// Structured-output schemas for the exercises Claude generates (MEJORAS R18).
// They are derived from the content schemas, so a change to a content schema reaches the generator without a second copy.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCHEMA_DIR = join(dirname(fileURLToPath(import.meta.url)), 'schemas');

/** Parts Claude can write: the ones whose key is a plain list of answers and whose text fits one reply. */
export const GENERATION_TYPES = Object.freeze(['rue.p1', 'rue.p2', 'rue.p3', 'rue.p4', 'rue.p5']);

/** Fields the server writes itself. */
const SERVER_FIELDS = new Set(['schemaVersion', 'examFormat', 'id', 'type', 'pool', 'difficulty', 'instructions', 'instructionsEs']);
/** Keywords structured outputs do not support. */
const UNSUPPORTED = ['minLength', 'maxLength', 'minimum', 'maximum', 'minItems', 'maxItems', 'uniqueItems', 'pattern', '$id', '$schema', 'title'];
/** Optional in the content schema, mandatory for Claude (the partial mark of Part 4 needs them). */
const REQUIRED_FOR_CLAUDE = new Set(['chunks']);
const MAX_ENUM_RANGE = 10;

/** Exam rubrics, fixed per type. Parts 1 to 4 are the ones of the first curated task; Part 5's does not name the curated article. */
export const GENERATION_RUBRICS = Object.freeze({
  'rue.p1': Object.freeze({
    instructions: 'For questions 1–8, read the text below and decide which answer (A, B, C or D) best fits each gap.',
    instructionsEs: 'Lee el texto y elige la opción (A–D) que mejor encaja en cada hueco.',
  }),
  'rue.p2': Object.freeze({
    instructions: 'For questions 1–8, read the text below and think of the word which best fits each gap. Use only one word in each gap.',
    instructionsEs: 'Lee el texto y escribe una sola palabra en cada hueco.',
  }),
  'rue.p3': Object.freeze({
    instructions: 'For questions 1–8, read the text below. Use the word given in capitals at the end of some of the lines to form a word that fits in the gap in the same line.',
    instructionsEs: 'Forma una palabra a partir de la palabra en mayúsculas para que encaje en el hueco.',
  }),
  'rue.p4': Object.freeze({
    instructions: 'For questions 1–6, complete the second sentence so that it has a similar meaning to the first sentence, using the word given. Do not change the word given. You must use between two and five words, including the word given.',
    instructionsEs: 'Completa la segunda frase con 2 a 5 palabras, incluida la palabra clave, que no puedes cambiar.',
  }),
  'rue.p5': Object.freeze({
    instructions: 'You are going to read an article. For questions 1–6, choose the answer (A, B, C or D) which you think fits best according to the text.',
    instructionsEs: 'Lee el texto y elige la opción (A–D) que mejor responde a cada pregunta según lo que dice el texto.',
  }),
});

const readJson = (file) => JSON.parse(readFileSync(join(SCHEMA_DIR, file), 'utf8'));

let common = null;

/** Replaces `common.json#/definitions/x` by the definition itself (deep copy). */
function resolveRefs(node) {
  if (Array.isArray(node)) return node.map(resolveRefs);
  if (node === null || typeof node !== 'object') return node;
  if (typeof node.$ref === 'string') {
    common ??= readJson('common.schema.json');
    const name = node.$ref.split('/').pop();
    const target = common.definitions[name];
    if (!target) throw new Error(`Unknown schema reference "${node.$ref}"`);
    return resolveRefs(target);
  }
  return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, resolveRefs(value)]));
}

/** An integer with a small `minimum`..`maximum` range becomes an enum: structured output has no range keywords. */
function rangeToEnum(node) {
  const { minimum, maximum } = node;
  if (node.type !== 'integer' || !Number.isInteger(minimum) || !Number.isInteger(maximum)) return node;
  if (maximum - minimum + 1 > MAX_ENUM_RANGE) return node;
  const rest = Object.fromEntries(Object.entries(node).filter(([key]) => key !== 'minimum' && key !== 'maximum'));
  return { ...rest, enum: Array.from({ length: maximum - minimum + 1 }, (_, i) => minimum + i) };
}

/**
 * @param {object} node a resolved schema node
 * @param {{ topLevel?: boolean }} [options]
 */
function simplify(node, { topLevel = false } = {}) {
  let out = rangeToEnum(node);
  out = Object.fromEntries(Object.entries(out).filter(([key]) => !UNSUPPORTED.includes(key) && key !== 'const'));
  if (out.items) out.items = simplify(out.items);
  if (out.type === 'object' && out.properties) {
    const originallyRequired = new Set(node.required ?? []);
    const kept = Object.entries(out.properties).filter(([name]) => {
      if (topLevel && SERVER_FIELDS.has(name)) return false;
      return originallyRequired.has(name) || REQUIRED_FOR_CLAUDE.has(name);
    });
    out.properties = Object.fromEntries(kept.map(([name, child]) => [name, simplify(child)]));
    out.required = Object.keys(out.properties);
    out.additionalProperties = false;
  }
  return out;
}

/**
 * JSON Schema for the draft Claude writes for a task type. The server adds the rest (id, type, pool,
 * difficulty, rubric) and then validates the whole file with the content validator.
 * @param {import('../types.js').TaskType} type one of GENERATION_TYPES
 */
export function toGenerationSchema(type) {
  if (!GENERATION_TYPES.includes(type)) throw new Error(`Cannot generate "${type}"; expected one of ${GENERATION_TYPES.join(', ')}`);
  const source = resolveRefs(readJson(`${type}.schema.json`));
  return simplify(source, { topLevel: true });
}
