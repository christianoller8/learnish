// One LEARNISH per data folder: a double click on LEARNISH.bat must not run two migrations/backups at once.
//
// The lock file holds `{ pid, port, startedAt }`. A lock must NEVER keep the app from starting when no LEARNISH is really
// running (a crash, a Task Manager kill or a power loss leaves the file behind, and after a reboot Windows reuses the pid
// for some unrelated process), so a lock is only honoured when the instance behind it can be shown to be alive.
import { closeSync, mkdirSync, openSync, readFileSync, statSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import { uptime } from 'node:os';
import { join } from 'node:path';

const FILE = 'learnish.lock';
/** An instance younger than this may still be starting (migration, backup) and not answer yet: it counts as alive. */
export const STARTING_GRACE_MS = 15_000;
const HEALTH_TIMEOUT_MS = 1500;
const READ_RETRIES = 10;
const READ_RETRY_MS = 100;

const processIsAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM'; // it exists but belongs to someone else
  }
};

/** Whether a LEARNISH answers on this port (same check as the launcher's isLearnishRunning). */
export async function learnishAnswers(port, timeoutMs = HEALTH_TIMEOUT_MS) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) return false;
    return (await response.json())?.app === 'learnish';
  } catch {
    return false;
  }
}

const alreadyRunning = () => Object.assign(new Error('LEARNISH ya está en marcha con estos datos.'), { code: 'LEARNISH_ALREADY_RUNNING' });
const sleepFor = (ms) => new Promise((done) => setTimeout(done, ms));

const readRaw = (file) => {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
};

/**
 * What a lock file says: `{ pid, port?, startedAt? }`, `null` when it is empty, truncated or garbage. An old pid-only lock
 * is read as `{ pid }`.
 */
function parseHolder(raw) {
  const text = raw.trim();
  if (/^\d+$/.test(text)) return { pid: Number(text) };
  try {
    const value = JSON.parse(text);
    if (value && Number.isInteger(value.pid) && value.pid > 0) return value;
  } catch {
    // not JSON
  }
  return null;
}

/**
 * Takes an exclusive lock file (`wx`) in the data folder. Throws `LEARNISH_ALREADY_RUNNING` only when a live instance holds
 * it. A lock is stale (and taken over) when its pid is dead or our own, it is older than the system boot, it cannot be read,
 * or, once the starting grace has passed, nothing answers `GET /api/health` at its port.
 * @param {string} dataDir
 * @param {{ port?: number, isAlive?: (pid: number) => boolean, checkHealth?: (port: number) => Promise<boolean>, pid?: number,
 *   now?: () => number, uptimeSeconds?: () => number, sleep?: (ms: number) => Promise<void>, afterTakeover?: () => void }} [options]
 * @returns {Promise<{ release: () => void, setPort: (port: number) => void }>}
 */
export async function acquireInstanceLock(dataDir, options = {}) {
  const { port = 0, isAlive = processIsAlive, checkHealth = learnishAnswers, pid = process.pid, now = Date.now, uptimeSeconds = uptime, sleep = sleepFor, afterTakeover } = options;
  mkdirSync(dataDir, { recursive: true });
  const file = join(dataDir, FILE);
  const record = { pid, port, startedAt: now() };
  let content = JSON.stringify(record);

  const create = () => {
    const fd = openSync(file, 'wx');
    try {
      writeSync(fd, content);
    } finally {
      closeSync(fd);
    }
  };

  /** The holder of an existing lock, waiting briefly while it is being written (the file is created before its content). */
  const readHolder = async () => {
    let raw = '';
    for (let attempt = 0; attempt < READ_RETRIES; attempt += 1) {
      raw = readRaw(file);
      if (parseHolder(raw)) break;
      await sleep(READ_RETRY_MS);
    }
    return { raw, holder: parseHolder(raw) };
  };

  const holderIsAlive = async (holder) => {
    if (!holder) return false; // empty or garbage that stayed that way
    if (holder.pid === pid) return false; // our own pid: a leftover of an earlier run that reused it
    if (!isAlive(holder.pid)) return false;
    let startedAt = Number(holder.startedAt);
    if (!Number.isFinite(startedAt)) {
      try {
        startedAt = statSync(file).mtimeMs;
      } catch {
        return false; // the lock vanished meanwhile
      }
    }
    if (startedAt < now() - uptimeSeconds() * 1000) return false; // written before the system started: the pid is someone else's now
    if (now() - startedAt < STARTING_GRACE_MS) return true; // still starting
    const lockPort = Number.isInteger(holder.port) && holder.port > 0 ? holder.port : port;
    return lockPort > 0 && (await checkHealth(lockPort));
  };

  try {
    create();
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const { raw, holder } = await readHolder();
    if (await holderIsAlive(holder)) throw alreadyRunning();
    // Take over. Nothing awaits from here to the end of the check, and the file is only removed if it still is the stale one.
    try {
      const current = readRaw(file);
      if (current !== '' && current !== raw) throw alreadyRunning(); // someone else replaced it meanwhile
      try {
        unlinkSync(file);
      } catch (gone) {
        if (gone.code !== 'ENOENT') throw gone; // the holder just released it: nothing to remove
      }
      create();
    } catch (retry) {
      if (retry.code === 'LEARNISH_ALREADY_RUNNING') throw retry;
      if (['EEXIST', 'EPERM', 'EBUSY'].includes(retry.code)) throw alreadyRunning();
      throw retry;
    }
    afterTakeover?.();
    if (readRaw(file) !== content) throw alreadyRunning(); // two processes took over the same stale lock: only the last one keeps it
  }

  let released = false;
  return {
    /** Records the port the server really listens on (the configured one may have been 0). */
    setPort(actual) {
      if (released || readRaw(file) !== content) return;
      content = JSON.stringify({ ...record, port: actual });
      try {
        writeFileSync(file, content);
      } catch {
        // the lock still holds; only the port hint is missing
      }
    },
    release() {
      if (released) return;
      released = true;
      try {
        if (readRaw(file) === content) unlinkSync(file);
      } catch {
        // already gone
      }
    },
  };
}
