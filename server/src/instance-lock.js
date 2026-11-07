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
//
// Writes are atomic: a refresh writes a temp file next to the lock and renames it over the lock, and a takeover first renames
// the stale lock to a unique name (only the process whose rename succeeds removes it) before it creates its own. Readers
// therefore never see a truncated lock, and a fresh lock created meanwhile is very unlikely to be deleted (a renamed fresh
// copy is put back, but that put-back is not atomic with the rename, so it is unlikely, not impossible).
// `inspectInstanceLock` applies the same rules without touching the file (the launcher uses it while it waits).
import { closeSync, existsSync, linkSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import { uptime } from 'node:os';
import { join } from 'node:path';

const FILE = 'learnish.lock';
/** A holder whose pid is alive and whose last refresh is newer than this may still be starting (backup, migration, VACUUM). */
export const STARTING_GRACE_MS = 180_000;
/** A running instance rewrites its lock this often (main.js), so its refresh age stays far below the grace. */
export const LIVE_REFRESH_MS = 30_000;
const HEALTH_TIMEOUT_MS = 1500;
const HEALTH_ATTEMPTS = 3;
const HEALTH_RETRY_MS = 500; // 3 x 1.5 s + 2 x 0.5 s = 5.5 s at most
const READ_RETRIES = 10;
const READ_RETRY_MS = 100;
const LOCK_RETRIES = 5; // EPERM/EBUSY on unlink or create (antivirus)
const CLOCK_SKEW_MS = 5000; // file times and clocks may differ a little; more than this in the future is a clock change
const WRITING_MS = 5000; // an empty or garbled lock this young is probably still being written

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
 * The shared rules for an existing lock: how to read it and whether its holder is alive. Used by the acquisition and by
 * `inspectInstanceLock`, so both always agree.
 */
function createJudge(file, { port, isAlive, checkHealth, pid, now, uptimeSeconds, sleep, readFile, statFile }) {
  /** The file text; '' when it does not exist; null on any other read error (never to be mistaken for an empty file). */
  const readRaw = () => {
    try {
      return readFile(file, 'utf8');
    } catch (error) {
      return error.code === 'ENOENT' ? '' : null;
    }
  };

  /** Whether the holder may still be starting: pid alive (checked by the caller), lock newer than the boot, last refresh recent. */
  const withinStartingGrace = (holder) => {
    let startedAt = Number(holder.startedAt);
    if (!Number.isFinite(startedAt)) {
      try {
        startedAt = statFile(file).mtimeMs;
      } catch {
        return false; // the lock vanished meanwhile
      }
    }
    const refreshedAt = Number.isFinite(Number(holder.refreshedAt)) ? Number(holder.refreshedAt) : startedAt;
    const current = now();
    if (startedAt > current + CLOCK_SKEW_MS || refreshedAt > current + CLOCK_SKEW_MS) return false; // the clock went back: unknown age
    // The boot rule. Windows Fast Startup (the default "shutdown") does NOT reset os.uptime(), so a lock written before such a
    // shutdown can look newer than the boot. The refresh-age rule below is what bounds old locks: nobody refreshes them.
    if (startedAt < current - uptimeSeconds() * 1000) return false; // written before the system started: the pid is someone else's now
    // A live instance refreshes its lock every LIVE_REFRESH_MS, so a recent refresh counts as alive even when its health probes
    // fail (a blocked event loop: the midnight backup, VACUUM, a DPAPI call).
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

  const holderPort = (holder) => (Number.isInteger(holder?.port) && holder.port > 0 ? holder.port : 0);

  /** 'stale' | 'starting' (within the grace, not probed) | 'alive' (answers health). */
  const judgeHolder = async (holder) => {
    if (holder.pid === pid) return 'stale'; // our own pid: a leftover of an earlier run that reused it
    if (!isAlive(holder.pid)) return 'stale';
    if (withinStartingGrace(holder)) return 'starting'; // alive either way: no need to probe
    const lockPort = holderPort(holder) || port;
    return lockPort > 0 && (await answers(lockPort)) ? 'alive' : 'stale';
  };

  return { readRaw, judgeHolder, holderPort };
}

const judgeDefaults = (options) => ({
  port: options.port ?? 0, isAlive: options.isAlive ?? processIsAlive, checkHealth: options.checkHealth ?? learnishAnswers, pid: options.pid ?? process.pid,
  now: options.now ?? Date.now, uptimeSeconds: options.uptimeSeconds ?? uptime, sleep: options.sleep ?? sleepFor,
  readFile: options.readFile ?? readFileSync, statFile: options.statFile ?? statSync,
});

/**
 * What an existing lock says right now, without changing anything (the launcher polls it). It does not sleep between polls,
 * but a holder that is past its grace is probed for health, which can take up to ~5.5 s.
 * 'free': no lock. 'stale': nobody alive behind it, the next start takes it. 'starting': its holder is alive and refreshing
 * (still booting). 'alive': its holder answers health. 'unreadable': the file cannot be read (antivirus?).
 * @param {string} dataDir
 * @param {Parameters<typeof acquireInstanceLock>[1]} [options] the same seams as the acquisition
 * @returns {Promise<{ state: 'free' | 'alive' | 'starting' | 'stale' | 'unreadable', port?: number }>}
 */
export async function inspectInstanceLock(dataDir, options = {}) {
  const deps = judgeDefaults(options);
  const file = join(dataDir, FILE);
  const { readRaw, judgeHolder, holderPort } = createJudge(file, deps);
  const raw = readRaw();
  if (raw === null) return { state: 'unreadable' };
  const holder = parseHolder(raw);
  if (!holder) {
    let mtimeMs;
    try {
      mtimeMs = deps.statFile(file).mtimeMs;
    } catch (error) {
      return error.code === 'ENOENT' ? { state: 'free' } : { state: 'unreadable' };
    }
    return { state: deps.now() - mtimeMs < WRITING_MS ? 'starting' : 'stale' }; // being written, or garbage that stayed that way
  }
  const state = await judgeHolder(holder);
  const port = holderPort(holder);
  return port > 0 ? { state, port } : { state };
}

/**
 * Takes an exclusive lock file (`wx`) in the data folder. Throws `LEARNISH_ALREADY_RUNNING` only when a live instance holds
 * it (see the order of decision at the top of this file).
 * @param {string} dataDir
 * @param {{ port?: number, isAlive?: (pid: number) => boolean, checkHealth?: (port: number) => Promise<boolean>, pid?: number,
 *   now?: () => number, uptimeSeconds?: () => number, sleep?: (ms: number) => Promise<void>, afterTakeover?: () => void,
 *   readFile?: (file: string, encoding: 'utf8') => string, statFile?: (file: string) => { mtimeMs: number },
 *   unlink?: (file: string) => void, rename?: (from: string, to: string) => void, link?: (existing: string, created: string) => void, createExclusive?: (file: string, text: string) => void, writeFile?: (file: string, text: string) => void,
 *   log?: { warn: (message: string) => void } }} [options]
 * @returns {Promise<{ release: () => void, setPort: (port: number) => void, refresh: () => void }>}
 */
export async function acquireInstanceLock(dataDir, options = {}) {
  const deps = judgeDefaults(options);
  const { port, pid, now, sleep, readFile } = deps;
  const { afterTakeover, unlink = unlinkSync, rename = renameSync, link = linkSync, createExclusive = (target, text) => {
    const fd = openSync(target, 'wx');
    try {
      writeSync(fd, text);
    } finally {
      closeSync(fd);
    }
  }, writeFile = writeFileSync, log = { warn: () => {} } } = options;
  mkdirSync(dataDir, { recursive: true });
  const file = join(dataDir, FILE);
  let state = { pid, port, startedAt: now() };
  let content = JSON.stringify(state);
  const { readRaw, judgeHolder } = createJudge(file, deps);
  const unique = (kind) => `${file}.${kind}-${pid}-${now()}-${Math.random().toString(36).slice(2, 8)}`;
  const discard = (path) => {
    try {
      unlink(path);
    } catch {
      // best effort: a leftover temp file is harmless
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

  const holderIsAlive = async (holder) => {
    if (!holder) return false; // empty or garbage that stayed that way
    return (await judgeHolder(holder)) !== 'stale';
  };

  /**
   * Replaces the stale lock `raw` with ours. The stale file is first renamed to a unique name (only the process whose rename
   * succeeds goes on), then ours is created with `wx`. A plain unlink followed by a create could delete a fresh lock that
   * another process created in between; the renamed copy is checked and a fresh lock is put back.
   */
  const takeOver = async (raw) => {
    for (let attempt = 0; ; attempt += 1) {
      const current = readRaw();
      if (current !== null) {
        if (current !== '' && current !== raw) throw alreadyRunning(); // someone else replaced it meanwhile
        try {
          const aside = unique('stale');
          let moved = false;
          try {
            rename(file, aside);
            moved = true;
          } catch (gone) {
            if (gone.code !== 'ENOENT') throw gone; // the holder just released it: nothing to remove
          }
          if (moved) {
            let copy = null;
            try {
              copy = readFile(aside, 'utf8');
            } catch {
              // unreadable copy: nothing to compare
            }
            if (raw !== '' && copy !== null && copy.trim() !== '' && copy !== raw) {
              // What we moved is not the stale lock we judged: a fresher one replaced it just before. Put it back.
              if (!existsSync(file)) {
                try {
                  rename(aside, file);
                } catch {
                  discard(aside);
                }
              } else {
                discard(aside);
              }
              throw alreadyRunning(parseHolder(copy));
            }
            discard(aside);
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
  let warned = false;
  let replacedWarned = false;
  let missingWarned = false;
  let recreateFailWarned = false; // "missing and could not recreate", tracked apart from `warned` so neither hides the other
  let emptyWarned = false;
  let emptySince = null; // when the lock file was first seen empty (null: not empty at the last refresh)
  /** True only when the lock file does not exist (an empty or unreadable file is not missing). */
  const isMissing = () => {
    try {
      deps.statFile(file);
      return false;
    } catch (error) {
      return error.code === 'ENOENT';
    }
  };
  const warnReplaced = () => {
    if (replacedWarned) return;
    replacedWarned = true;
    log.warn('El archivo data\\learnish.lock ya no es el de esta ventana (otra instancia lo ha reemplazado): dejo de actualizarlo.');
  };
  /**
   * Rewrites our lock with `patch` and a fresh refreshedAt, atomically (temp file + rename). Does nothing once released or
   * taken over by someone else. A failed write leaves the lock as it was and is reported once.
   * A deleted lock is recreated exclusively so a lock that a new instance created meanwhile is never overwritten: first a
   * temp file + link (atomic content), and where hard links are unsupported (FAT32, exFAT, some network or cloud drives) an
   * exclusive `wx` create. An empty lock may be a new instance between its create and its write, so it is restored only if
   * it has stayed empty for WRITING_MS and is still empty when we look again just before restoring it.
   */
  const rewrite = (patch) => {
    if (released) return;
    let onDisk = readRaw();
    let recreate = false;
    let restoreEmpty = false;
    if (onDisk !== '') emptySince = null;
    if (onDisk !== content) {
      if (onDisk === '' && isMissing()) {
        // Deleted while we run (someone followed advice to delete it, or an antivirus quarantined it): put ours back, because
        // without the file a second launcher could start a second instance.
        recreate = true;
      } else if (onDisk === '') {
        if (emptySince === null) emptySince = now();
        if (now() - emptySince < WRITING_MS) return; // maybe a new instance is writing it right now: look again later
        onDisk = readRaw(); // just before restoring: it may have been filled meanwhile
        if (onDisk !== '') {
          emptySince = null;
          if (onDisk !== null && onDisk !== content) warnReplaced();
          return;
        }
        restoreEmpty = true;
      } else {
        // Replaced by someone else (null is a read error: it may be back next time, so it is not reported).
        if (onDisk !== null) warnReplaced();
        return;
      }
    }
    const next = { ...state, ...patch, refreshedAt: now() };
    const text = JSON.stringify(next);
    const temp = unique('tmp');
    try {
      writeFile(temp, text);
      if (recreate) {
        try {
          link(temp, file);
        } catch (linkError) {
          if (linkError.code === 'EEXIST') throw linkError;
          createExclusive(file, text); // no hard links on this file system: an exclusive create is portable
        }
      } else {
        rename(temp, file);
      }
    } catch (error) {
      discard(temp);
      if (restoreEmpty) emptySince = null; // wait the whole grace again before the next attempt
      if (recreate && error.code === 'EEXIST') {
        warnReplaced(); // a new instance created the lock in the meantime
        return;
      }
      if (recreate) {
        if (!recreateFailWarned) {
          recreateFailWarned = true;
          log.warn(`No se ha podido recrear el archivo data\\learnish.lock y sigue sin existir: ${error.message}`);
        }
      } else if (!warned) {
        warned = true;
        log.warn(`No he podido actualizar el archivo data\\learnish.lock: ${error.message}`);
      }
      return; // the lock still holds as it was; only the hint is missing
    }
    discard(temp); // after a link (or the fallback) the temp name is no longer needed
    state = next;
    content = text;
    emptySince = null;
    recreateFailWarned = false;
    // Said only now that it is true.
    if (recreate && !missingWarned) {
      missingWarned = true;
      log.warn('El archivo data\\learnish.lock había desaparecido y LEARNISH lo ha vuelto a crear.');
    }
    if (restoreEmpty && !emptyWarned) {
      emptyWarned = true;
      log.warn('El archivo data\\learnish.lock estaba vacío y LEARNISH lo ha restaurado.');
    }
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
