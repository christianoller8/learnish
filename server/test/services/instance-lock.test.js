import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir, uptime } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { STARTING_GRACE_MS, acquireInstanceLock, inspectInstanceLock, learnishAnswers } from '../../src/instance-lock.js';
import { safePort } from '../safe-port.js';
import { removeTempDir } from '../support/temp-dir.js';

const tmp = mkdtempSync(join(tmpdir(), 'learnish-lock-'));
afterAll(() => removeTempDir(tmp));
let n = 0;
const fresh = () => join(tmp, `d${(n += 1)}`);
const lockFile = (dir) => join(dir, 'learnish.lock');
const readLock = (dir) => JSON.parse(readFileSync(lockFile(dir), 'utf8'));
const writeLock = (dir, content) => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(lockFile(dir), typeof content === 'string' ? content : JSON.stringify(content));
};

const OTHER_PID = process.pid + 1000;
const OLD = Date.now() - 10 * STARTING_GRACE_MS; // well past the starting grace, well after boot
const noWait = { sleep: async () => {} };
const alive = { isAlive: () => true };

/** Everything a stale lock check can look at, with a foreign live pid and a health check that says nobody answers. */
const foreignLock = (over = {}) => ({ pid: OTHER_PID, port: 5317, startedAt: OLD, ...over });

describe('acquireInstanceLock', () => {
  it('takes the lock with pid, port and start time inside and releases it', async () => {
    const dir = fresh();
    const lock = await acquireInstanceLock(dir, { ...alive, port: 5317 });
    expect(readLock(dir)).toEqual({ pid: process.pid, port: 5317, startedAt: expect.any(Number) });
    lock.release();
    expect(existsSync(lockFile(dir))).toBe(false);
    lock.release(); // idempotent
  });

  it('records the port the server really listens on', async () => {
    const dir = fresh();
    const lock = await acquireInstanceLock(dir, { ...alive, port: 0 });
    lock.setPort(6123);
    expect(readLock(dir)).toMatchObject({ pid: process.pid, port: 6123 });
    lock.release();
    expect(existsSync(lockFile(dir))).toBe(false);
  });

  it('refuses a second instance while a live one answers on its port', async () => {
    const dir = fresh();
    writeLock(dir, foreignLock());
    const checkHealth = vi.fn(async () => true);
    await expect(acquireInstanceLock(dir, { ...alive, checkHealth, ...noWait })).rejects.toMatchObject({ code: 'LEARNISH_ALREADY_RUNNING' });
    expect(checkHealth).toHaveBeenCalledWith(5317);
    expect(readLock(dir).pid).toBe(OTHER_PID); // untouched
  });

  it('refuses while the holder is still starting and does not answer yet', async () => {
    const dir = fresh();
    writeLock(dir, foreignLock({ startedAt: Date.now() - 1000 }));
    const checkHealth = vi.fn(async () => false);
    await expect(acquireInstanceLock(dir, { ...alive, checkHealth, ...noWait })).rejects.toMatchObject({ code: 'LEARNISH_ALREADY_RUNNING' });
    expect(checkHealth).not.toHaveBeenCalled();
  });

  describe('a stale lock never keeps the app from starting', () => {
    const takesOver = async (content, options = {}) => {
      const dir = fresh();
      writeLock(dir, content);
      const lock = await acquireInstanceLock(dir, { checkHealth: async () => false, ...noWait, ...options });
      expect(readLock(dir)).toMatchObject({ pid: options.pid ?? process.pid });
      lock.release();
      expect(existsSync(lockFile(dir))).toBe(false);
    };

    it('the pid is dead', () => takesOver(foreignLock(), { isAlive: () => false }));

    it('pid reuse: a foreign live pid that nothing answers for is stale', () => takesOver(foreignLock(), { ...alive, checkHealth: async () => false }));

    it('pid reuse: whatever answers on the port must be a LEARNISH', async () => {
      const port = await safePort();
      const impostor = createServer((req, res) => res.end('{"app":"other"}'));
      await new Promise((done) => impostor.listen(port, '127.0.0.1', done));
      try {
        expect(await learnishAnswers(port)).toBe(false);
        await takesOver(foreignLock({ port }), { ...alive, checkHealth: learnishAnswers });
      } finally {
        impostor.close();
      }
    });

    it('a lock older than the system boot is stale even if its pid is alive and nothing answers', async () => {
      const bootedAgo = 60 * 60; // the machine started one hour ago
      const checkHealth = vi.fn(async () => false);
      const written = foreignLock({ startedAt: Date.now() - 2 * bootedAgo * 1000, refreshedAt: Date.now() - 1000 }); // refreshed a second ago, but started before boot
      await takesOver(written, { ...alive, checkHealth, uptimeSeconds: () => bootedAgo });
      expect(checkHealth).toHaveBeenCalledTimes(3); // no starting grace for it: the health check decides
    });

    it('a lock with our own pid is stale', () => takesOver(foreignLock({ pid: process.pid }), { ...alive, checkHealth: async () => true }));

    it('a lock with an unparsable content is stale', async () => {
      await takesOver('not-a-pid', alive);
      await takesOver('{"pid": 12', alive); // truncated
      await takesOver('{"pid": "x"}', alive);
    });

    it('an old pid-only lock follows the same rules', async () => {
      await takesOver(String(OTHER_PID), { isAlive: () => false });
      const dir = fresh();
      writeLock(dir, String(OTHER_PID));
      // the pid is alive and the file is brand new (the grace applies), so it is honoured
      await expect(acquireInstanceLock(dir, { ...alive, checkHealth: async () => false, ...noWait })).rejects.toMatchObject({ code: 'LEARNISH_ALREADY_RUNNING' });
    });

    it('works with the real process checks: a real pid with no listener, and the real uptime', async () => {
      const dir = fresh();
      writeLock(dir, { pid: process.ppid, port: await safePort(), startedAt: Date.now() - uptime() * 1000 - 5000 });
      (await acquireInstanceLock(dir, noWait)).release();
      writeLock(dir, { pid: process.ppid, port: await safePort(), startedAt: OLD });
      (await acquireInstanceLock(dir, noWait)).release();
    });
  });

  it('retries a lock that is being written (empty file) before deciding', async () => {
    const dir = fresh();
    writeLock(dir, '');
    const sleep = vi.fn(async () => {
      if (sleep.mock.calls.length === 3) writeLock(dir, foreignLock()); // the holder finishes writing
    });
    await expect(acquireInstanceLock(dir, { ...alive, checkHealth: async () => true, sleep })).rejects.toMatchObject({ code: 'LEARNISH_ALREADY_RUNNING' });
    expect(sleep).toHaveBeenCalledTimes(3);
    expect(readLock(dir).pid).toBe(OTHER_PID); // the holder was not unlinked
  });

  it('still takes over an empty lock after the retries run out', async () => {
    const dir = fresh();
    writeLock(dir, '');
    const sleep = vi.fn(async () => {});
    (await acquireInstanceLock(dir, { ...alive, sleep })).release();
    expect(sleep).toHaveBeenCalledTimes(10);
  });

  it('a double takeover of the same stale lock leaves exactly one holder', async () => {
    const dir = fresh();
    writeLock(dir, foreignLock());
    const results = await Promise.allSettled([
      acquireInstanceLock(dir, { ...alive, checkHealth: async () => false, ...noWait }),
      acquireInstanceLock(dir, { ...alive, checkHealth: async () => false, ...noWait }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected').map((r) => r.reason.code)).toEqual(['LEARNISH_ALREADY_RUNNING']);
    results.find((r) => r.status === 'fulfilled').value.release();
  });

  it('behaves as already running when another process takes the lock right after our takeover', async () => {
    const dir = fresh();
    writeLock(dir, foreignLock());
    const afterTakeover = () => writeLock(dir, foreignLock({ pid: OTHER_PID + 1, startedAt: Date.now() })); // the other taker wins the race
    await expect(acquireInstanceLock(dir, { ...alive, checkHealth: async () => false, afterTakeover, ...noWait })).rejects.toMatchObject({ code: 'LEARNISH_ALREADY_RUNNING' });
    expect(readLock(dir).pid).toBe(OTHER_PID + 1); // and the winner's lock is not removed
  });

  describe('a slow first start (L1)', () => {
    const longUptime = { uptimeSeconds: () => 30 * 24 * 3600 };

    it('honours a holder that was refreshed recently even minutes after it started, without asking health', async () => {
      const dir = fresh();
      const now = Date.now();
      writeLock(dir, foreignLock({ startedAt: now - 10 * 60_000, refreshedAt: now - 5000 }));
      const checkHealth = vi.fn(async () => false);
      await expect(acquireInstanceLock(dir, { ...alive, ...longUptime, checkHealth, ...noWait })).rejects.toMatchObject({ code: 'LEARNISH_ALREADY_RUNNING' });
      expect(checkHealth).not.toHaveBeenCalled();
      expect(readLock(dir).pid).toBe(OTHER_PID);
    });

    it('the grace is measured from the last refresh: a holder silent for longer than the grace is stale', async () => {
      const dir = fresh();
      const now = Date.now();
      writeLock(dir, foreignLock({ startedAt: now - 20 * 60_000, refreshedAt: now - STARTING_GRACE_MS - 1000 }));
      (await acquireInstanceLock(dir, { ...alive, ...longUptime, checkHealth: async () => false, ...noWait })).release();
    });

    it('the grace is about three minutes', () => {
      expect(STARTING_GRACE_MS).toBeGreaterThanOrEqual(150_000);
      expect(STARTING_GRACE_MS).toBeLessThanOrEqual(210_000);
    });

    it('refresh() rewrites the lock with a newer refreshedAt and keeps pid, port and startedAt', async () => {
      const dir = fresh();
      let clock = 1_000_000;
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, now: () => clock });
      clock += 60_000;
      lock.refresh();
      expect(readLock(dir)).toEqual({ pid: process.pid, port: 5317, startedAt: 1_000_000, refreshedAt: 1_060_000 });
      lock.setPort(6000);
      expect(readLock(dir)).toMatchObject({ port: 6000, startedAt: 1_000_000 });
      lock.release();
      expect(existsSync(lockFile(dir))).toBe(false);
      lock.refresh(); // after release it does nothing
      expect(existsSync(lockFile(dir))).toBe(false);
    });

    it('refresh() leaves a lock that another process took over alone', async () => {
      const dir = fresh();
      const lock = await acquireInstanceLock(dir);
      writeLock(dir, foreignLock({ pid: 999999 }));
      lock.refresh();
      expect(readLock(dir)).toEqual(foreignLock({ pid: 999999 }));
    });
  });

  describe('health probes (L2)', () => {
    it('a holder past its grace that answers only on the third probe is alive', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock());
      const answers = [false, false, true];
      const checkHealth = vi.fn(async () => answers.shift());
      const sleep = vi.fn(async () => {});
      await expect(acquireInstanceLock(dir, { ...alive, checkHealth, sleep })).rejects.toMatchObject({ code: 'LEARNISH_ALREADY_RUNNING' });
      expect(checkHealth).toHaveBeenCalledTimes(3);
      expect(sleep).toHaveBeenCalledTimes(2);
      expect(readLock(dir).pid).toBe(OTHER_PID);
    });

    it('a holder past its grace that answers on the second probe is alive and stops probing', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock());
      const answers = [false, true];
      const checkHealth = vi.fn(async () => answers.shift());
      await expect(acquireInstanceLock(dir, { ...alive, checkHealth, ...noWait })).rejects.toMatchObject({ code: 'LEARNISH_ALREADY_RUNNING' });
      expect(checkHealth).toHaveBeenCalledTimes(2);
    });

    it('a holder past its grace that never answers is stale after three probes about half a second apart', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock());
      const checkHealth = vi.fn(async () => false);
      const waits = [];
      const sleep = async (ms) => {
        waits.push(ms);
      };
      (await acquireInstanceLock(dir, { ...alive, checkHealth, sleep })).release();
      expect(checkHealth).toHaveBeenCalledTimes(3);
      expect(waits).toEqual([500, 500]);
    });
  });

  describe('clock changes and unreadable files (L3)', () => {
    const denied = (code) => Object.assign(new Error(code), { code });

    it('a startedAt in the future gets no grace: a silent holder is stale', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock({ startedAt: Date.now() + 3_600_000 }));
      const checkHealth = vi.fn(async () => false);
      (await acquireInstanceLock(dir, { ...alive, checkHealth, ...noWait })).release();
      expect(checkHealth).toHaveBeenCalled();
    });

    it('a refreshedAt in the future gets no grace either', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock({ startedAt: Date.now() - 1000, refreshedAt: Date.now() + 3_600_000 }));
      const checkHealth = vi.fn(async () => false);
      (await acquireInstanceLock(dir, { ...alive, checkHealth, ...noWait })).release();
      expect(checkHealth).toHaveBeenCalled();
    });

    it('a future startedAt still counts as alive when the holder answers health', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock({ startedAt: Date.now() + 3_600_000 }));
      await expect(acquireInstanceLock(dir, { ...alive, checkHealth: async () => true, ...noWait })).rejects.toMatchObject({ code: 'LEARNISH_ALREADY_RUNNING' });
      expect(readLock(dir).pid).toBe(OTHER_PID);
    });

    it('a holder that answers health stays alive even when its lock predates the boot', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock({ startedAt: Date.now() - 7200_000 }));
      await expect(acquireInstanceLock(dir, { ...alive, uptimeSeconds: () => 3600, checkHealth: async () => true, ...noWait })).rejects.toMatchObject({ code: 'LEARNISH_ALREADY_RUNNING' });
    });

    it('a read error that is neither ENOENT nor an empty file never unlinks the lock', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock());
      const readFile = vi.fn(() => {
        throw denied('EPERM');
      });
      const sleep = vi.fn(async () => {});
      await expect(acquireInstanceLock(dir, { ...alive, checkHealth: async () => false, readFile, sleep })).rejects.toMatchObject({ code: 'LEARNISH_ALREADY_RUNNING' });
      expect(readFile.mock.calls.length).toBeGreaterThan(1); // it retried
      expect(readLock(dir).pid).toBe(OTHER_PID); // and the holder's lock is still there
    });

    it('a read error that goes away is retried and then judged on the content', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock());
      let failures = 2;
      const readFile = vi.fn((file, encoding) => {
        if (failures-- > 0) throw denied('EBUSY');
        return readFileSync(file, encoding);
      });
      (await acquireInstanceLock(dir, { ...alive, checkHealth: async () => false, readFile, ...noWait })).release();
    });

    it('a lock that vanishes (ENOENT) is simply taken', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock());
      let misses = 11; // the holder reads and the takeover read see no file; the final check sees ours
      const readFile = (file, encoding) => {
        if (misses-- > 0) throw denied('ENOENT');
        return readFileSync(file, encoding);
      };
      (await acquireInstanceLock(dir, { ...alive, readFile, ...noWait })).release();
    });

    it('retries a rename that antivirus holds (EPERM) a few times before taking over', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock());
      let failures = 2;
      const rename = vi.fn((from, to) => {
        if (failures-- > 0) throw denied('EPERM');
        renameSync(from, to);
      });
      const lock = await acquireInstanceLock(dir, { ...alive, checkHealth: async () => false, rename, ...noWait });
      expect(rename).toHaveBeenCalledTimes(3);
      expect(readLock(dir).pid).toBe(process.pid);
      lock.release();
    });

    it('gives up as already running when the rename keeps failing', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock());
      const rename = vi.fn(() => {
        throw denied('EBUSY');
      });
      await expect(acquireInstanceLock(dir, { ...alive, checkHealth: async () => false, rename, ...noWait })).rejects.toMatchObject({ code: 'LEARNISH_ALREADY_RUNNING' });
      expect(rename.mock.calls.length).toBeGreaterThan(1);
      expect(readLock(dir).pid).toBe(OTHER_PID);
    });
  });

  describe('the error names the holder port (L4)', () => {
    it('carries the port the holder wrote', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock({ port: 6123 }));
      await expect(acquireInstanceLock(dir, { ...alive, checkHealth: async () => true, ...noWait })).rejects.toMatchObject({ code: 'LEARNISH_ALREADY_RUNNING', port: 6123 });
    });

    it('has no port when the holder did not record one yet', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock({ port: 0, startedAt: Date.now() - 1000 }));
      const error = await acquireInstanceLock(dir, { ...alive, ...noWait }).catch((e) => e);
      expect(error.code).toBe('LEARNISH_ALREADY_RUNNING');
      expect(error.port).toBeUndefined();
    });
  });

  describe('atomic writes and rename-based takeover (W4)', () => {
    const leftovers = (dir) => readdirSync(dir).filter((name) => name !== 'learnish.lock');

    it('refresh replaces the lock with a rename of a temp file from the same folder and leaves nothing behind', async () => {
      const dir = fresh();
      const rename = vi.fn(renameSync);
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, rename });
      lock.refresh();
      expect(rename).toHaveBeenCalledTimes(1);
      const [from, to] = rename.mock.calls[0];
      expect(to).toBe(lockFile(dir));
      expect(dirname(from)).toBe(dir);
      expect(from).not.toBe(to);
      expect(leftovers(dir)).toEqual([]);
      expect(readLock(dir)).toMatchObject({ pid: process.pid, refreshedAt: expect.any(Number) });
      lock.release();
    });

    it('never truncates the lock in place: the content is complete at the moment it is replaced', async () => {
      const dir = fresh();
      const seen = [];
      const rename = vi.fn((from, to) => {
        seen.push([JSON.parse(readFileSync(from, 'utf8')), readLock(dir)]); // the temp file is whole, the lock is still the old one
        renameSync(from, to);
      });
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, now: () => 5000, rename });
      lock.setPort(6000);
      expect(seen).toHaveLength(1);
      expect(seen[0][0]).toMatchObject({ port: 6000, refreshedAt: 5000 });
      expect(seen[0][1]).toEqual({ pid: process.pid, port: 5317, startedAt: 5000 });
      lock.release();
    });

    it('warns once when its lock was replaced by someone else, instead of skipping every refresh silently', async () => {
      const dir = fresh();
      const warn = vi.fn();
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, log: { warn } });
      writeLock(dir, foreignLock({ port: 6000 }));
      lock.refresh();
      lock.setPort(5400);
      lock.refresh();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toMatch(/learnish\.lock/);
      expect(readLock(dir).pid).toBe(OTHER_PID); // the other lock is left alone
      lock.release();
      expect(readLock(dir).pid).toBe(OTHER_PID);
    });

    it('recreates a lock that was deleted while it runs and says so, without claiming another instance replaced it (F2)', async () => {
      const dir = fresh();
      const warn = vi.fn();
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, log: { warn } });
      unlinkSync(lockFile(dir));
      lock.setPort(5400);
      expect(readLock(dir)).toMatchObject({ pid: process.pid, port: 5400, refreshedAt: expect.any(Number) });
      lock.refresh();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toContain('data\\learnish.lock');
      expect(warn.mock.calls[0][0]).toMatch(/desaparecido/);
      expect(warn.mock.calls[0][0]).not.toMatch(/reemplazado/);
      lock.release();
      expect(existsSync(lockFile(dir))).toBe(false);
    });

    it('does not claim it recreated a deleted lock when the write fails, and still warns accurately later (X1)', async () => {
      const dir = fresh();
      const warn = vi.fn();
      let failing = true;
      const writeFile = (file, text) => {
        if (failing) throw Object.assign(new Error('EROFS'), { code: 'EROFS' });
        writeFileSync(file, text);
      };
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, log: { warn }, writeFile });
      unlinkSync(lockFile(dir));
      lock.refresh();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).not.toMatch(/vuelto a crear/);
      expect(existsSync(lockFile(dir))).toBe(false);
      failing = false;
      lock.refresh();
      expect(warn).toHaveBeenCalledTimes(2);
      expect(warn.mock.calls[1][0]).toMatch(/vuelto a crear/);
      expect(readLock(dir)).toMatchObject({ pid: process.pid });
      lock.release();
    });

    it('recreates a deleted lock exclusively: a lock created by a new instance meanwhile is never overwritten (X2)', async () => {
      const dir = fresh();
      const warn = vi.fn();
      const writeFile = (file, text) => {
        writeFileSync(file, text);
        writeFileSync(lockFile(dir), JSON.stringify(foreignLock({ port: 6000 }))); // a new launcher wins the race
      };
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, log: { warn }, writeFile });
      unlinkSync(lockFile(dir));
      lock.refresh();
      expect(readLock(dir).pid).toBe(OTHER_PID);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toMatch(/reemplazado/);
      expect(warn.mock.calls[0][0]).not.toMatch(/vuelto a crear/);
      expect(leftovers(dir)).toEqual([]);
      lock.refresh();
      expect(warn).toHaveBeenCalledTimes(1);
      lock.release();
      expect(readLock(dir).pid).toBe(OTHER_PID);
    });

    const unsupportedLink = (code) => () => {
      throw Object.assign(new Error(code), { code });
    };

    it.each(['EPERM', 'ENOSYS', 'EINVAL', 'UNKNOWN'])('recreates a deleted lock without hard links (%s) through an exclusive create (Z1)', async (code) => {
      const dir = fresh();
      const warn = vi.fn();
      const link = vi.fn(unsupportedLink(code));
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, log: { warn }, link });
      unlinkSync(lockFile(dir));
      lock.setPort(5400);
      expect(link).toHaveBeenCalledTimes(1);
      expect(readLock(dir)).toMatchObject({ pid: process.pid, port: 5400 });
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toMatch(/vuelto a crear/);
      expect(leftovers(dir)).toEqual([]);
      lock.release();
      expect(existsSync(lockFile(dir))).toBe(false);
    });

    it('says the lock is still missing when neither the link nor the exclusive create works, and warns again after a later success (Z1)', async () => {
      const dir = fresh();
      const warn = vi.fn();
      let failing = true;
      const fail = (code) => Object.assign(new Error(code), { code });
      const link = () => {
        throw fail('EPERM');
      };
      const createExclusive = (file, text) => {
        if (failing) throw fail('EIO');
        writeFileSync(file, text, { flag: 'wx' });
      };
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, log: { warn }, link, createExclusive });
      unlinkSync(lockFile(dir));
      lock.refresh();
      lock.refresh();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toMatch(/sigue sin existir/);
      expect(warn.mock.calls[0][0]).not.toMatch(/vuelto a crear/);
      expect(existsSync(lockFile(dir))).toBe(false);
      expect(leftovers(dir)).toEqual([]);
      failing = false;
      lock.refresh();
      expect(readLock(dir)).toMatchObject({ pid: process.pid });
      expect(warn).toHaveBeenCalledTimes(2);
      expect(warn.mock.calls[1][0]).toMatch(/vuelto a crear/);
      expect(leftovers(dir)).toEqual([]);
      lock.release();
    });

    it('does not let the sticky update warning hide a later failure to recreate the lock (Z1)', async () => {
      const dir = fresh();
      const warn = vi.fn();
      let renameFails = true;
      const rename = (from, to) => {
        if (renameFails) throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
        renameSync(from, to);
      };
      const fail = () => {
        throw Object.assign(new Error('EIO'), { code: 'EIO' });
      };
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, log: { warn }, rename, link: fail, createExclusive: fail });
      lock.refresh(); // an ordinary update failure: warned
      expect(warn).toHaveBeenCalledTimes(1);
      unlinkSync(lockFile(dir));
      lock.refresh();
      expect(warn).toHaveBeenCalledTimes(2);
      expect(warn.mock.calls[1][0]).toMatch(/sigue sin existir/);
      renameFails = false;
      lock.release();
    });

    it('treats EEXIST from the exclusive create as a lock that another instance created, never overwriting it (Z1)', async () => {
      const dir = fresh();
      const warn = vi.fn();
      const link = unsupportedLink('ENOSYS');
      const createExclusive = (file) => {
        writeFileSync(file, JSON.stringify(foreignLock({ port: 6000 })));
        throw Object.assign(new Error('EEXIST'), { code: 'EEXIST' });
      };
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, log: { warn }, link, createExclusive });
      unlinkSync(lockFile(dir));
      lock.refresh();
      expect(readLock(dir).pid).toBe(OTHER_PID);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toMatch(/reemplazado/);
      expect(leftovers(dir)).toEqual([]);
      lock.refresh();
      expect(warn).toHaveBeenCalledTimes(1);
      lock.release();
      expect(readLock(dir).pid).toBe(OTHER_PID);
    });

    it('leaves an empty lock alone until it has been empty for 5 s and then restores it, with an accurate warning (Z2)', async () => {
      const dir = fresh();
      const warn = vi.fn();
      const clock = { t: 1_000_000 };
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, log: { warn }, now: () => clock.t });
      writeFileSync(lockFile(dir), '');
      lock.refresh();
      clock.t += 10; // back-to-back refreshes during boot must not count as a second sighting
      lock.refresh();
      expect(warn).not.toHaveBeenCalled();
      expect(readFileSync(lockFile(dir), 'utf8')).toBe('');
      clock.t += 6000;
      lock.refresh();
      expect(readLock(dir)).toMatchObject({ pid: process.pid, port: 5317 });
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toMatch(/vacío/);
      expect(warn.mock.calls[0][0]).not.toMatch(/reemplazado/);
      lock.refresh();
      expect(warn).toHaveBeenCalledTimes(1);
      lock.release();
      expect(existsSync(lockFile(dir))).toBe(false);
    });

    it('restarts the empty-file wait when the file stops being empty or goes missing in between (Z2)', async () => {
      const dir = fresh();
      const clock = { t: 1_000_000 };
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, log: { warn: () => {} }, now: () => clock.t });
      writeFileSync(lockFile(dir), '');
      lock.refresh(); // first sighting at t
      unlinkSync(lockFile(dir));
      clock.t += 1000;
      lock.refresh(); // missing: recreated, and the empty state is reset
      expect(readLock(dir)).toMatchObject({ pid: process.pid });
      writeFileSync(lockFile(dir), '');
      clock.t += 5500; // 6.5 s after the FIRST sighting, but only 0 s after the new one
      lock.refresh();
      expect(readFileSync(lockFile(dir), 'utf8')).toBe('');
      lock.release();
    });

    it('does not overwrite a lock that was filled between the first sighting and the restore (Z2)', async () => {
      const dir = fresh();
      const warn = vi.fn();
      const clock = { t: 1_000_000 };
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, log: { warn }, now: () => clock.t });
      writeFileSync(lockFile(dir), '');
      lock.refresh();
      writeLock(dir, foreignLock());
      clock.t += 6000;
      lock.refresh();
      expect(readLock(dir).pid).toBe(OTHER_PID);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toMatch(/reemplazado/);
      lock.release();
      expect(readLock(dir).pid).toBe(OTHER_PID);
    });

    it('keeps the replaced warning for a file that exists with other content (F2)', async () => {
      const dir = fresh();
      const warn = vi.fn();
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, log: { warn } });
      writeLock(dir, foreignLock());
      lock.refresh();
      expect(warn.mock.calls[0][0]).toMatch(/reemplazado/);
      expect(warn.mock.calls[0][0]).not.toMatch(/desaparecido/);
      lock.release();
    });

    it('does not warn about a lock that merely cannot be read for a moment', async () => {
      const dir = fresh();
      const warn = vi.fn();
      let broken = false;
      const readFile = (file, encoding) => {
        if (broken) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
        return readFileSync(file, encoding);
      };
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, log: { warn }, readFile });
      broken = true;
      lock.refresh();
      expect(warn).not.toHaveBeenCalled();
      broken = false;
      lock.release();
    });

    it('warns once when a refresh cannot be written, cleans its temp file and keeps the lock as it was', async () => {
      const dir = fresh();
      const warn = vi.fn();
      const rename = vi.fn(() => {
        throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
      });
      const lock = await acquireInstanceLock(dir, { ...alive, port: 5317, log: { warn }, rename });
      lock.refresh();
      lock.refresh();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toMatch(/learnish\.lock/);
      expect(leftovers(dir)).toEqual([]);
      expect(readLock(dir)).toMatchObject({ pid: process.pid, port: 5317 });
      lock.release();
      expect(existsSync(lockFile(dir))).toBe(false); // it still owns the lock it created
    });

    it('takes over a stale lock by renaming it to a unique name first, never by unlinking the lock path', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock());
      const rename = vi.fn(renameSync);
      const unlink = vi.fn(unlinkSync);
      const lock = await acquireInstanceLock(dir, { ...alive, checkHealth: async () => false, rename, unlink, ...noWait });
      expect(rename).toHaveBeenCalledTimes(1);
      const [from, to] = rename.mock.calls[0];
      expect(from).toBe(lockFile(dir));
      expect(dirname(to)).toBe(dir);
      expect(to).not.toBe(from);
      expect(unlink.mock.calls.map(([file]) => file)).not.toContain(lockFile(dir));
      expect(leftovers(dir)).toEqual([]); // the renamed copy is removed
      expect(readLock(dir).pid).toBe(process.pid);
      lock.release();
    });

    it('puts back a fresh lock that appeared between the stale check and the rename, and reports already running', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock());
      const fresher = foreignLock({ pid: OTHER_PID + 1, startedAt: Date.now() });
      let raced = false;
      const rename = vi.fn((from, to) => {
        if (!raced) {
          raced = true;
          writeLock(dir, fresher); // another process replaced the stale lock just before our rename
        }
        renameSync(from, to);
      });
      await expect(acquireInstanceLock(dir, { ...alive, checkHealth: async () => false, rename, ...noWait })).rejects.toMatchObject({ code: 'LEARNISH_ALREADY_RUNNING' });
      expect(readLock(dir)).toEqual(fresher);
      expect(leftovers(dir)).toEqual([]);
    });
  });

  describe('inspectInstanceLock (W1)', () => {
    const inspect = (dir, options = {}) => inspectInstanceLock(dir, { ...alive, checkHealth: async () => false, ...noWait, ...options });

    it('is free when there is no lock', async () => {
      expect(await inspect(fresh())).toEqual({ state: 'free' });
    });

    it('is stale for a dead pid and for our own pid', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock());
      expect(await inspect(dir, { isAlive: () => false })).toMatchObject({ state: 'stale' });
      writeLock(dir, foreignLock({ pid: process.pid }));
      expect(await inspect(dir)).toMatchObject({ state: 'stale' });
    });

    it('is starting while the holder refreshes inside the grace, with the port it wrote, and does not probe', async () => {
      const dir = fresh();
      const now = Date.now();
      writeLock(dir, foreignLock({ port: 6123, startedAt: now - 10 * 60_000, refreshedAt: now - 5000 }));
      const checkHealth = vi.fn(async () => false);
      expect(await inspect(dir, { checkHealth, uptimeSeconds: () => 30 * 24 * 3600 })).toEqual({ state: 'starting', port: 6123 });
      expect(checkHealth).not.toHaveBeenCalled();
    });

    it('is alive when a holder past its grace answers health, and stale when it does not', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock({ port: 6123 }));
      expect(await inspect(dir, { checkHealth: async () => true })).toEqual({ state: 'alive', port: 6123 });
      const checkHealth = vi.fn(async () => false);
      expect(await inspect(dir, { checkHealth })).toMatchObject({ state: 'stale' });
      expect(checkHealth).toHaveBeenCalledTimes(3);
    });

    it('is unreadable when the file cannot be read, without retrying', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock());
      const readFile = vi.fn(() => {
        throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
      });
      expect(await inspect(dir, { readFile })).toEqual({ state: 'unreadable' });
      expect(readFile).toHaveBeenCalledTimes(1);
    });

    it('is starting for a lock that is being written (empty and brand new) and stale once an empty or garbage file is old', async () => {
      const dir = fresh();
      writeLock(dir, '');
      expect(await inspect(dir)).toMatchObject({ state: 'starting' });
      expect(await inspect(dir, { now: () => Date.now() + 3_600_000 })).toMatchObject({ state: 'stale' });
      writeLock(dir, 'garbage');
      expect(await inspect(dir, { now: () => Date.now() + 3_600_000 })).toMatchObject({ state: 'stale' });
    });

    it('changes nothing on disk', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock());
      const before = readFileSync(lockFile(dir), 'utf8');
      await inspect(dir, { isAlive: () => false });
      await inspect(dir);
      expect(readFileSync(lockFile(dir), 'utf8')).toBe(before);
      expect(readdirSync(dir)).toEqual(['learnish.lock']);
    });
  });

  it('does not delete a lock that another process took over', async () => {
    const dir = fresh();
    const lock = await acquireInstanceLock(dir);
    writeLock(dir, foreignLock({ pid: 999999 }));
    lock.release();
    expect(existsSync(lockFile(dir))).toBe(true);
  });
});
