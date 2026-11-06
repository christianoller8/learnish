// Loads content/ into SQLite when its hash changed (ARCHITECTURE §4.3).
import { createHash } from 'node:crypto';
import { bundleCounts, canonicalJson, projectContent, validateContent } from '../../content-schema/index.js';
import { fsContentSource } from './fs-source.js';

/**
 * @typedef {{ file: string, path: string, code: string, message: string }} ContentIssue
 * @typedef {{
 *   ok: boolean,            true when no file had errors
 *   reloaded: boolean,      true when the projection in SQLite was rebuilt by this call
 *   hash: string | null,    sha256 of the valid files (null when the folder is missing)
 *   loadedAt: number | null,
 *   counts: import('../../types.js').ContentCounts | null,
 *   errorCount: number, warningCount: number,
 *   errors: ContentIssue[], warnings: ContentIssue[]
 * }} ContentLoadReport
 */

/** sha256 of `path + '\n' + canonical JSON` of every valid file, in path order. */
function hashValidFiles(valid) {
  const hash = createHash('sha256');
  for (const file of valid) hash.update(`${file.path}\n${canonicalJson(file.data)}`);
  return hash.digest('hex');
}

const formatIssue = (issue) => `${issue.file || '(content)'}${issue.path ? ` ${issue.path}` : ''}: ${issue.message}`;

/**
 * Reads, validates and (only when the hash changed) projects the content into SQLite. Never throws for bad
 * content: errors go to the logger and the report so the server can always start.
 * @param {{ contentDir: string, adapters: { content: import('../../ports/content.js').ContentRepository }, clock: import('../../ports/clock.js').Clock,
 *   logger?: { info?: Function, warn?: Function, error?: Function }, source?: (dir: string) => { exists: boolean, files: { path: string, text: string }[] } }} options
 * @returns {ContentLoadReport}
 */
export function loadContent({ contentDir, adapters, clock, logger, source = fsContentSource }) {
  const { exists, files } = source(contentDir);
  if (!exists) {
    const error = { file: '', path: '', code: 'content-dir-missing', message: `the content folder "${contentDir}" does not exist` };
    logger?.error?.(`content: ${error.message}`);
    const meta = adapters.content.getMeta();
    return {
      ok: false, reloaded: false, hash: meta?.hash ?? null, loadedAt: meta?.loadedAt ?? null, counts: meta?.counts ?? null,
      errorCount: 1, warningCount: 0, errors: [error], warnings: [],
    };
  }

  const { valid, errors, warnings } = validateContent(files);
  for (const issue of errors) logger?.error?.(`content: ${formatIssue(issue)}`);
  for (const issue of warnings) logger?.warn?.(`content: ${formatIssue(issue)}`);

  const hash = hashValidFiles(valid);
  const current = adapters.content.getMeta();
  let reloaded = false;
  let { loadedAt, counts } = current ?? { loadedAt: null, counts: null };
  if (current?.hash !== hash) {
    const bundle = projectContent(valid);
    loadedAt = clock.now();
    adapters.content.replaceAll(bundle, { hash, loadedAt });
    counts = bundleCounts(bundle);
    reloaded = true;
  }
  logger?.info?.(`content: ${reloaded ? 'loaded' : 'up to date'} (${valid.length} files, ${errors.length} errors, ${warnings.length} warnings)`);

  return { ok: errors.length === 0, reloaded, hash, loadedAt, counts, errorCount: errors.length, warningCount: warnings.length, errors, warnings };
}
