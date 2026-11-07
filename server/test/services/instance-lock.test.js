import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { acquireInstanceLock } from '../../src/instance-lock.js';

const tmp = mkdtempSync(join(tmpdir(), 'learnish-lock-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
let n = 0;
const fresh = () => join(tmp, `d${(n += 1)}`);

describe('acquireInstanceLock', () => {
  it('takes the lock with the pid inside and releases it', () => {
    const dir = fresh();
    const lock = acquireInstanceLock(dir, { isAlive: () => true });
    expect(readFileSync(join(dir, 'learnish.lock'), 'utf8').trim()).toBe(String(process.pid));
    lock.release();
    expect(existsSync(join(dir, 'learnish.lock'))).toBe(false);
    lock.release(); // idempotent
  });

  it('refuses a second instance while the first pid is alive', () => {
    const dir = fresh();
    const first = acquireInstanceLock(dir, { isAlive: () => true });
    expect(() => acquireInstanceLock(dir, { isAlive: () => true })).toThrow(expect.objectContaining({ code: 'LEARNISH_ALREADY_RUNNING' }));
    first.release();
    acquireInstanceLock(dir, { isAlive: () => true }).release();
  });

  it('takes over a lock whose pid is dead or whose content is garbage', () => {
    const dir = fresh();
    acquireInstanceLock(dir, { isAlive: () => true });
    const lock = acquireInstanceLock(dir, { isAlive: () => false });
    expect(readFileSync(join(dir, 'learnish.lock'), 'utf8').trim()).toBe(String(process.pid));
    lock.release();
    writeFileSync(join(dir, 'learnish.lock'), 'not-a-pid');
    acquireInstanceLock(dir).release();
  });

  it('does not delete a lock that another process took over', () => {
    const dir = fresh();
    const lock = acquireInstanceLock(dir);
    writeFileSync(join(dir, 'learnish.lock'), '999999');
    lock.release();
    expect(existsSync(join(dir, 'learnish.lock'))).toBe(true);
  });
});
