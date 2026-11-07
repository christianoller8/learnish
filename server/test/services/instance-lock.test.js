import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir, uptime } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { STARTING_GRACE_MS, acquireInstanceLock, learnishAnswers } from '../../src/instance-lock.js';
import { safePort } from '../safe-port.js';

const tmp = mkdtempSync(join(tmpdir(), 'learnish-lock-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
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

    it('a lock older than the system boot is stale even if its pid is alive', () => {
      const bootedAgo = 60 * 60; // the machine started one hour ago
      const checkHealth = vi.fn(async () => true);
      return takesOver(foreignLock({ startedAt: Date.now() - 2 * bootedAgo * 1000 }), { ...alive, checkHealth, uptimeSeconds: () => bootedAgo }).then(() => expect(checkHealth).not.toHaveBeenCalled());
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

  it('does not delete a lock that another process took over', async () => {
    const dir = fresh();
    const lock = await acquireInstanceLock(dir);
    writeLock(dir, foreignLock({ pid: 999999 }));
    lock.release();
    expect(existsSync(lockFile(dir))).toBe(true);
  });
});
