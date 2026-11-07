// One LEARNISH per data folder: a double click on LEARNISH.bat must not run two migrations/backups at once.
import { closeSync, mkdirSync, openSync, readFileSync, unlinkSync, writeSync } from 'node:fs';
import { join } from 'node:path';

const FILE = 'learnish.lock';

const processIsAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM'; // it exists but belongs to someone else
  }
};

const alreadyRunning = () => Object.assign(new Error('LEARNISH ya está en marcha con estos datos.'), { code: 'LEARNISH_ALREADY_RUNNING' });

/**
 * Takes an exclusive lock file (`wx`, the pid inside) in the data folder. A lock whose pid is dead (or unreadable) is stale
 * and taken over. Throws `LEARNISH_ALREADY_RUNNING` when a live instance holds it.
 * @param {string} dataDir
 * @param {{ isAlive?: (pid: number) => boolean }} [options]
 * @returns {{ release: () => void }}
 */
export function acquireInstanceLock(dataDir, { isAlive = processIsAlive } = {}) {
  mkdirSync(dataDir, { recursive: true });
  const file = join(dataDir, FILE);
  const create = () => {
    const fd = openSync(file, 'wx');
    try {
      writeSync(fd, String(process.pid));
    } finally {
      closeSync(fd);
    }
  };
  try {
    create();
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const pid = Number.parseInt(readHolder(file), 10);
    if (Number.isInteger(pid) && pid > 0 && isAlive(pid)) throw alreadyRunning();
    try {
      unlinkSync(file);
      create();
    } catch (retry) {
      if (retry.code === 'EEXIST' || retry.code === 'ENOENT' || retry.code === 'EPERM' || retry.code === 'EBUSY') throw alreadyRunning();
      throw retry;
    }
  }
  let released = false;
  return {
    release() {
      if (released) return;
      released = true;
      try {
        if (readHolder(file).trim() === String(process.pid)) unlinkSync(file);
      } catch {
        // already gone
      }
    },
  };
}

function readHolder(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}
