import { rmSync } from 'node:fs';

const TOLERATED = new Set(['EPERM', 'EBUSY', 'ENOTEMPTY']);

/**
 * Best-effort cleanup of a temp folder. On Windows antivirus may hold a just-closed file for a while: retry, and if it is
 * still held leave the folder for the OS temp cleanup instead of failing a test that already passed.
 * @param {string} dir
 * @param {typeof rmSync} [remove] seam for the tests
 */
export function removeTempDir(dir, remove = rmSync) {
  try {
    remove(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch (error) {
    if (!TOLERATED.has(error?.code)) throw error;
  }
}
