// Rotating log of the errors reported by the browser (ARCHITECTURE §3.2 ClientErrorLog, §11 privacy).
import { appendFile, mkdir, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';

const DEFAULT_MAX_BYTES = 1024 * 1024;
const KEEP_FILES = 3;
// Writing texts must never end up here: keep every field short.
const LIMITS = { message: 1000, stack: 4000, route: 200 };

const clip = (value, max) => (value === undefined || value === null ? undefined : String(value).slice(0, max));

function lineFor(entry) {
  const time = new Date(entry.at);
  const out = { at: (Number.isNaN(time.getTime()) ? new Date() : time).toISOString(), message: clip(entry.message ?? '', LIMITS.message) };
  const stack = clip(entry.stack, LIMITS.stack);
  const route = clip(entry.route, LIMITS.route);
  if (stack !== undefined) out.stack = stack;
  if (route !== undefined) out.route = route;
  return `${JSON.stringify(out)}\n`;
}

/**
 * Appends JSON lines to `client-errors.log` and rotates it when it reaches `maxBytes` (1 MB), keeping
 * 3 files in total: `client-errors.log`, `client-errors.1.log` and `client-errors.2.log` (the oldest).
 * @param {{ dir: string, maxBytes?: number }} options
 * @returns {import('../../ports/error-log.js').ClientErrorLog}
 */
export function createClientErrorLog({ dir, maxBytes = DEFAULT_MAX_BYTES }) {
  const current = join(dir, 'client-errors.log');
  const rotated = (n) => join(dir, `client-errors.${n}.log`);
  let queue = Promise.resolve();

  async function rotateIfNeeded() {
    let size = 0;
    try {
      size = (await stat(current)).size;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (size < maxBytes) return;
    await rm(rotated(KEEP_FILES - 1), { force: true });
    for (let n = KEEP_FILES - 2; n >= 1; n -= 1) {
      await rename(rotated(n), rotated(n + 1)).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
      });
    }
    await rename(current, rotated(1));
  }

  return {
    append(entry) {
      const line = lineFor(entry ?? {});
      const task = queue.then(async () => {
        await mkdir(dir, { recursive: true });
        await rotateIfNeeded();
        await appendFile(current, line, 'utf8');
      });
      queue = task.catch(() => {});
      return task;
    },
  };
}
