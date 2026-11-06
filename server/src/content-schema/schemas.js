import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

const SCHEMA_DIR = join(dirname(fileURLToPath(import.meta.url)), 'schemas');

let ajvInstance = null;

/** Ajv with every content schema registered (compiled lazily, once). */
export function getAjv() {
  if (ajvInstance) return ajvInstance;
  const ajv = new Ajv({
    allErrors: true,
    strict: true,
    strictTypes: false,
    allowUnionTypes: true,
    discriminator: true,
  });
  addFormats(ajv);
  for (const file of readdirSync(SCHEMA_DIR).filter((f) => f.endsWith('.schema.json')).sort()) {
    ajv.addSchema(JSON.parse(readFileSync(join(SCHEMA_DIR, file), 'utf8')));
  }
  ajvInstance = ajv;
  return ajv;
}

/** Name of the schema (`$id` without `.json`) that applies to a file. */
export function schemaNameFor(kind, data) {
  if (kind === 'task') return typeof data?.type === 'string' ? data.type : null;
  if (kind === 'theory') return 'theory';
  if (kind === 'vocab') return 'vocab-deck';
  if (kind === 'exam') return 'exam';
  return null;
}

/**
 * Validates `data` against a named schema.
 * @returns {{ path: string, message: string }[]} empty when valid
 */
export function validateSchema(name, data) {
  const validate = getAjv().getSchema(`${name}.json`);
  if (!validate) return [{ path: '', message: `no schema named "${name}"` }];
  if (validate(data)) return [];
  const seen = new Set();
  const issues = [];
  for (const error of validate.errors ?? []) {
    if (error.keyword === 'if') continue;
    const message = describe(error);
    const key = `${error.instancePath}|${message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    issues.push({ path: error.instancePath, message });
  }
  return issues;
}

function describe(error) {
  const { keyword, params, message } = error;
  if (keyword === 'additionalProperties') return `unexpected property "${params.additionalProperty}"`;
  if (keyword === 'required') return `missing required property "${params.missingProperty}"`;
  if (keyword === 'enum') return `must be one of: ${params.allowedValues.join(', ')}`;
  if (keyword === 'const') return `must be ${JSON.stringify(params.allowedValue)}`;
  if (keyword === 'discriminator') return `${message} (${JSON.stringify(params)})`;
  return message ?? keyword;
}
