import { createHash } from 'node:crypto';
import { KIND_BY_FOLDER } from './constants.js';

/** Forward slashes, no leading `./`. */
export function normalizePath(path) {
  return String(path).replace(/\\/g, '/').replace(/^\.\//, '');
}

/** `task` | `theory` | `vocab` | `exam` from the top-level folder, or null. */
export function kindFromPath(path) {
  return KIND_BY_FOLDER[normalizePath(path).split('/')[0]] ?? null;
}

/** File name without folder and `.json`. */
export function baseName(path) {
  return normalizePath(path).split('/').pop().replace(/\.json$/i, '');
}

/** Canonical JSON of a parsed file: the same text whatever the line endings of the source. */
export function canonicalJson(data) {
  return JSON.stringify(data);
}

/** sha256 (hex) of the canonical JSON; used by the review ledger. */
export function canonicalHash(data) {
  return createHash('sha256').update(canonicalJson(data)).digest('hex');
}

/** Collapses all whitespace runs to a single space and trims. */
export function collapseSpaces(text) {
  return String(text).replace(/\s+/g, ' ').trim();
}

/** Text of a script (list of turns) as one string. */
export function scriptText(script) {
  return script.map((turn) => turn.text).join(' ');
}

/** Id of a mock or practice task is `<type with dashes>-...`: `rue.p1` -> `rue-p1`. */
export function typeSlug(type) {
  return type.replace('.', '-');
}
