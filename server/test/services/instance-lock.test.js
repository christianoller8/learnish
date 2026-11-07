import { existsSync, mkdirSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir, uptime } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { STARTING_GRACE_MS, acquireInstanceLock, learnishAnswers } from '../../src/instance-lock.js';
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

    it('retries an unlink that antivirus holds (EPERM) a few times before taking over', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock());
      let failures = 2;
      const unlink = vi.fn((file) => {
        if (failures-- > 0) throw denied('EPERM');
        unlinkSync(file);
      });
      const lock = await acquireInstanceLock(dir, { ...alive, checkHealth: async () => false, unlink, ...noWait });
      expect(unlink).toHaveBeenCalledTimes(3);
      expect(readLock(dir).pid).toBe(process.pid);
      lock.release();
    });

    it('gives up as already running when the unlink keeps failing', async () => {
      const dir = fresh();
      writeLock(dir, foreignLock());
      const unlink = vi.fn(() => {
        throw denied('EBUSY');
      });
      await expect(acquireInstanceLock(dir, { ...alive, checkHealth: async () => false, unlink, ...noWait })).rejects.toMatchObject({ code: 'LEARNISH_ALREADY_RUNNING' });
      expect(unlink.mock.calls.length).toBeGreaterThan(1);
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

  it('does not delete a lock that another process took over', async () => {
    const dir = fresh();
    const lock = await acquireInstanceLock(dir);
    writeLock(dir, foreignLock({ pid: 999999 }));
    lock.release();
    expect(existsSync(lockFile(dir))).toBe(true);
  });
});
