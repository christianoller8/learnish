import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readContentDir } from '../../src/content-schema/read-dir.js';

export const FIXTURES_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'content');
export const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

let cache = null;

/** Parsed fixture files as `{ path, data }`, a fresh deep copy each call. */
export function fixtureFiles() {
  cache ??= readContentDir(FIXTURES_DIR).files.map((f) => ({ path: f.path, data: JSON.parse(f.text) }));
  return structuredClone(cache);
}

/** One fixture file's data by path. */
export function fixture(path) {
  const found = fixtureFiles().find((f) => f.path === path);
  if (!found) throw new Error(`no fixture ${path}`);
  return found.data;
}

/** Fixture files where `path` has been edited by `edit(data)` (it may also return new data). */
export function edited(path, edit) {
  const files = fixtureFiles();
  const target = files.find((f) => f.path === path);
  if (!target) throw new Error(`no fixture ${path}`);
  target.data = edit(target.data) ?? target.data;
  return files;
}

/** Fixture files without the given paths. */
export function without(...paths) {
  return fixtureFiles().filter((f) => !paths.includes(f.path));
}

/** Fixture files plus extra ones. */
export function withFiles(...extra) {
  return [...fixtureFiles(), ...extra];
}

export function codes(issues, file) {
  return issues.filter((i) => file === undefined || i.file === file).map((i) => i.code);
}

export function raw(path) {
  return readFileSync(join(FIXTURES_DIR, path), 'utf8');
}
