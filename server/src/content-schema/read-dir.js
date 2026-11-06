import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

function walk(root, relative = '') {
  const found = [];
  const entries = readdirSync(join(root, relative), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const rel = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...walk(root, rel));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.json')) found.push(rel);
  }
  return found;
}

/**
 * Reads every `*.json` under a content folder (recursively, alphabetical order).
 * A folder that does not exist is treated as empty.
 * @param {string} dir
 * @returns {{ exists: boolean, files: { path: string, text: string }[] }}
 */
export function readContentDir(dir) {
  if (!existsSync(dir)) return { exists: false, files: [] };
  const files = walk(dir).map((path) => ({ path, text: readFileSync(join(dir, path), 'utf8') }));
  return { exists: true, files };
}
