// One LEARNISH per data folder: a double click on LEARNISH.bat must not run two migrations/backups at once.
//
// The lock file holds `{ pid, port, startedAt, refreshedAt? }`. Two rules decide everything:
//  1. A lock must NEVER keep the app from starting when no LEARNISH is really running (a crash, a Task Manager kill, a
//     power loss, a reused pid, a clock change or a reboot leave a lock behind), so a lock is only honoured when the
//     instance behind it can be shown to be alive.
//  2. In the normal double-click case two instances must never run their database work at the same time, even when the
//     first start is slow: the booting instance refreshes the lock at each slow milestone and counts as alive while those
//     refreshes keep coming (STARTING_GRACE_MS from the LAST refresh).
//
// Order of decision for an existing lock:
//  1. The pid is dead, or it is our own pid: stale.
//  2. The holder answers GET /api/health (up to 3 probes): alive.
//  3. Otherwise the holder is within the starting grace (pid alive, lock newer than the boot, last refresh recent and not
//     in the future): alive. (It is checked before the probes only to skip them: the result is the same.)
//  4. Otherwise: stale.
//  5. Unparsable content after the retries is stale. A read ERROR (not ENOENT, not empty) is never stale: it is retried
//     and, if it persists, treated as "already running".
import { closeSync, mkdirSync, openSync, readFileSync, statSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import { uptime } from 'node:os';
import { join } from 'node:path';

const FILE = 'learnish.lock';
/** A holder whose pid is alive and whose last refresh is newer than this may still be starting (backup, migration, VACUUM). */
export const STARTING_GRACE_MS = 180_000;
const HEALTH_TIMEOUT_MS = 1500;
const HEALTH_ATTEMPTS = 3;
const HEALTH_RETRY_MS = 500; // 3 x 1.5 s + 2 x 0.5 s = 5.5 s at most
const READ_RETRIES = 10;
const READ_RETRY_MS = 100;
const LOCK_RETRIES = 5; // EPERM/EBUSY on unlink or create (antivirus)
const CLOCK_SKEW_MS = 5000; // file times and clocks may differ a little; more than this in the future is a clock change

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

/** `LEARNISH_ALREADY_RUNNING`, with the holder's port when it is known (the launcher waits for it there). */
const alreadyRunning = (holder) => {
  const error = Object.assign(new Error('LEARNISH ya está en marcha con estos datos.'), { code: 'LEARNISH_ALREADY_RUNNING' });
  if (Number.isInteger(holder?.port) && holder.port > 0) error.port = holder.port;
  return error;
};
const sleepFor = (ms) => new Promise((done) => setTimeout(done, ms));
const transient = (error) => error?.code === 'EPERM' || error?.code === 'EBUSY';

/**
 * What a lock file says: `{ pid, port?, startedAt?, refreshedAt? }`, `null` when it is empty, truncated or garbage. An old
 * pid-only lock is read as `{ pid }`.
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
 * it (see the order of decision at the top of this file).
 * @param {string} dataDir
 * @param {{ port?: number, isAlive?: (pid: number) => boolean, checkHealth?: (port: number) => Promise<boolean>, pid?: number,
 *   now?: () => number, uptimeSeconds?: () => number, sleep?: (ms: number) => Promise<void>, afterTakeover?: () => void,
 *   readFile?: (file: string, encoding: 'utf8') => string, unlink?: (file: string) => void }} [options]
 * @returns {Promise<{ release: () => void, setPort: (port: number) => void, refresh: () => void }>}
 */
export async function acquireInstanceLock(dataDir, options = {}) {
  const {
    port = 0, isAlive = processIsAlive, checkHealth = learnishAnswers, pid = process.pid, now = Date.now, uptimeSeconds = uptime,
    sleep = sleepFor, afterTakeover, readFile = readFileSync, unlink = unlinkSync,
  } = options;
  mkdirSync(dataDir, { recursive: true });
  const file = join(dataDir, FILE);
  let state = { pid, port, startedAt: now() };
  let content = JSON.stringify(state);

  /** The file text; '' when it does not exist; null on any other read error (never to be mistaken for an empty file). */
  const readRaw = () => {
    try {
      return readFile(file, 'utf8');
    } catch (error) {
      return error.code === 'ENOENT' ? '' : null;
    }
  };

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
      raw = readRaw();
      if (raw !== null && parseHolder(raw)) break;
      await sleep(READ_RETRY_MS);
    }
    if (raw === null) throw alreadyRunning(); // unreadable, not empty: we cannot tell, so we do not take it
    return { raw, holder: parseHolder(raw) };
  };

  /** Whether the holder may still be starting: pid alive (checked by the caller), lock newer than the boot, last refresh recent. */
  const withinStartingGrace = (holder) => {
    let startedAt = Number(holder.startedAt);
    if (!Number.isFinite(startedAt)) {
      try {
        startedAt = statSync(file).mtimeMs;
      } catch {
        return false; // the lock vanished meanwhile
      }
    }
    const refreshedAt = Number.isFinite(Number(holder.refreshedAt)) ? Number(holder.refreshedAt) : startedAt;
    const current = now();
    if (startedAt > current + CLOCK_SKEW_MS || refreshedAt > current + CLOCK_SKEW_MS) return false; // the clock went back: unknown age
    if (startedAt < current - uptimeSeconds() * 1000) return false; // written before the system started: the pid is someone else's now
    return current - refreshedAt < STARTING_GRACE_MS;
  };

  /** Up to HEALTH_ATTEMPTS probes: one slow answer (a blocked event loop) must not condemn a live instance. */
  const answers = async (lockPort) => {
    for (let attempt = 0; attempt < HEALTH_ATTEMPTS; attempt += 1) {
      if (await checkHealth(lockPort)) return true;
      if (attempt + 1 < HEALTH_ATTEMPTS) await sleep(HEALTH_RETRY_MS);
    }
    return false;
  };

  const holderIsAlive = async (holder) => {
    if (!holder) return false; // empty or garbage that stayed that way
    if (holder.pid === pid) return false; // our own pid: a leftover of an earlier run that reused it
    if (!isAlive(holder.pid)) return false;
    if (withinStartingGrace(holder)) return true; // alive either way: no need to probe
    const lockPort = Number.isInteger(holder.port) && holder.port > 0 ? holder.port : port;
    return lockPort > 0 && (await answers(lockPort));
  };

  /** Replaces the stale lock `raw` with ours. The file is only removed while it still is the stale one. */
  const takeOver = async (raw) => {
    for (let attempt = 0; ; attempt += 1) {
      const current = readRaw();
      if (current !== null) {
        if (current !== '' && current !== raw) throw alreadyRunning(); // someone else replaced it meanwhile
        try {
          try {
            unlink(file);
          } catch (gone) {
            if (gone.code !== 'ENOENT') throw gone; // the holder just released it: nothing to remove
          }
          create();
          return;
        } catch (error) {
          if (error.code === 'EEXIST') throw alreadyRunning();
          if (!transient(error)) throw error;
        }
      }
      if (attempt + 1 >= LOCK_RETRIES) throw alreadyRunning(); // antivirus keeps the file: do not guess
      await sleep(READ_RETRY_MS);
    }
  };

  let exists = false;
  for (let attempt = 0; ; attempt += 1) {
    try {
      create();
      break;
    } catch (error) {
      if (error.code === 'EEXIST') {
        exists = true;
        break;
      }
      if (!transient(error) || attempt + 1 >= LOCK_RETRIES) throw error;
      await sleep(READ_RETRY_MS);
    }
  }
  if (exists) {
    const { raw, holder } = await readHolder();
    if (await holderIsAlive(holder)) throw alreadyRunning(holder);
    await takeOver(raw);
    afterTakeover?.();
    if (readRaw() !== content) throw alreadyRunning(); // two processes took over the same stale lock: only the last one keeps it
  }

  let released = false;
  /** Rewrites our lock with `patch` and a fresh refreshedAt. Does nothing once released or taken over by someone else. */
  const rewrite = (patch) => {
    if (released || readRaw() !== content) return;
    const next = { ...state, ...patch, refreshedAt: now() };
    const text = JSON.stringify(next);
    try {
      writeFileSync(file, text);
    } catch {
      return; // the lock still holds as it was; only the hint is missing
    }
    state = next;
    content = text;
  };

  return {
    /** Records the port the server really listens on (the configured one may have been 0). */
    setPort(actual) {
      rewrite({ port: actual });
    },
    /** Tells other starts that this one is alive and still booting (call it after each slow step). */
    refresh() {
      rewrite({});
    },
    release() {
      if (released) return;
      released = true;
      try {
        if (readRaw() === content) unlinkSync(file);
      } catch {
        // already gone
      }
    },
  };
}
