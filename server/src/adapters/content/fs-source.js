import { readContentDir } from '../../content-schema/index.js';

/**
 * Reads every `*.json` under the content folder (recursive, alphabetical). A UTF-8 byte order mark is dropped.
 * @param {string} contentDir
 * @returns {{ exists: boolean, files: { path: string, text: string }[] }}
 */
export function fsContentSource(contentDir) {
  const { exists, files } = readContentDir(contentDir);
  return { exists, files: files.map((file) => ({ path: file.path, text: file.text.replace(/^\uFEFF/, '') })) };
}
