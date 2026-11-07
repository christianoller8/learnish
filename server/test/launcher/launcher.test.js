import { mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { SHUTDOWN_SIGNALS, installShutdown } from '../../src/shutdown.js';
import { safePort } from '../safe-port.js';
import { EventEmitter } from 'node:events';
import { DEFAULT_PORT, MAX_WAIT_MS, MESSAGES, launcherLog, appWindowCommand, browserCommand, checkNodeVersion, findEdge, openLearnish, portFromEnv, isLearnishRunning, main, waitForInstance, needsBuild, needsInstall, newestMtime } from '../../../scripts/launch.mjs';
import { acquireInstanceLock, inspectInstanceLock } from '../../src/instance-lock.js';
import { removeTempDir } from '../support/temp-dir.js';

const root = mkdtempSync(join(tmpdir(), 'learnish-launcher-'));
afterAll(() => removeTempDir(root));

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
let counter = 0;
const fresh = () => {
  counter += 1;
  const dir = join(root, `case-${counter}`);
  mkdirSync(dir, { recursive: true });
  return dir;
};
const touch = (path, secondsAgo = 0) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, 'x');
  const when = new Date(Date.now() - secondsAgo * 1000);
  utimesSync(path, when, when);
};

describe('checkNodeVersion', () => {
  it.each([['24.16.0', true], ['v22.12.0', true], ['22.11.9', false], ['22.12.1', true], ['20.19.0', false], ['23.0.0', true]])('%s -> %s', (version, ok) => {
    expect(checkNodeVersion(version)).toBe(ok);
  });
});

describe('portFromEnv', () => {
  it.each([[undefined, DEFAULT_PORT], ['', DEFAULT_PORT], ['5320', 5320]])('%j -> %s', (value, port) => {
    expect(portFromEnv({ LEARNISH_PORT: value })).toBe(port);
  });
});

describe('installShutdown', () => {
  it('handles the console-close signals like Ctrl+C, closing once', async () => {
    expect(SHUTDOWN_SIGNALS).toEqual(expect.arrayContaining(['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']));
    const proc = new EventEmitter();
    const close = vi.fn(() => Promise.resolve());
    const exit = vi.fn();
    const onStop = vi.fn();
    installShutdown({ proc, close, exit, onStop });
    for (const signal of SHUTDOWN_SIGNALS) expect(proc.listenerCount(signal)).toBe(1);
    proc.emit('SIGHUP');
    proc.emit('SIGINT');
    proc.emit('SIGBREAK');
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));
    expect(close).toHaveBeenCalledTimes(1);
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);
  });
});

describe('needsInstall', () => {
  it('needs an install when node_modules is missing', () => {
    expect(needsInstall(fresh())).toBe(true);
  });

  it('does not when the install is newer than the lockfile', () => {
    const dir = fresh();
    touch(join(dir, 'package-lock.json'), 100);
    touch(join(dir, 'node_modules', '.package-lock.json'), 10);
    expect(needsInstall(dir)).toBe(false);
  });

  it('does when the lockfile is newer than the install', () => {
    const dir = fresh();
    touch(join(dir, 'node_modules', '.package-lock.json'), 100);
    touch(join(dir, 'package-lock.json'), 10);
    expect(needsInstall(dir)).toBe(true);
  });

  it('does not require a lockfile', () => {
    const dir = fresh();
    touch(join(dir, 'node_modules', '.package-lock.json'));
    expect(needsInstall(dir)).toBe(false);
  });
});

describe('needsBuild', () => {
  const built = (dir) => {
    touch(join(dir, 'client', 'dist', 'index.html'), 100);
    touch(join(dir, 'client', 'dist', '.build-stamp'), 50);
  };

  it('needs a build without dist or without a stamp', () => {
    const dir = fresh();
    expect(needsBuild(dir)).toBe(true);
    touch(join(dir, 'client', 'dist', 'index.html'));
    expect(needsBuild(dir)).toBe(true);
  });

  it('is up to date when nothing changed after the stamp', () => {
    const dir = fresh();
    touch(join(dir, 'client', 'src', 'main.jsx'), 200);
    touch(join(dir, 'client', 'index.html'), 200);
    built(dir);
    expect(needsBuild(dir)).toBe(false);
  });

  it.each([['src/app/App.jsx'], ['public/theme-init.js'], ['index.html'], ['vite.config.js'], ['package.json']])('needs a build when client/%s is newer', (file) => {
    const dir = fresh();
    built(dir);
    touch(join(dir, 'client', file), 5);
    expect(needsBuild(dir)).toBe(true);
  });

  it('ignores node_modules inside the client', () => {
    const dir = fresh();
    built(dir);
    touch(join(dir, 'client', 'src', 'node_modules', 'x.js'), 5);
    expect(needsBuild(dir)).toBe(false);
  });
});

describe('newestMtime', () => {
  it('is 0 for a missing path and the newest file of a folder', () => {
    const dir = fresh();
    expect(newestMtime(join(dir, 'nope'))).toBe(0);
    touch(join(dir, 'a', 'old.txt'), 100);
    touch(join(dir, 'a', 'sub', 'new.txt'), 1);
    expect(Date.now() - newestMtime(join(dir, 'a'))).toBeLessThan(5000);
  });
});

describe('isLearnishRunning', () => {
  const serve = async (handler) => {
    const port = await safePort(); // not 0: fetch refuses some of the ports the OS may hand out
    return new Promise((resolve) => {
      const server = createServer(handler);
      server.listen(port, '127.0.0.1', () => resolve(server));
    });
  };
  const closeAll = (server) => new Promise((resolve) => server.close(resolve));

  it('recognises LEARNISH by its health endpoint', async () => {
    const server = await serve((req, res) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ status: 'ok', app: 'learnish' }));
    });
    try {
      expect(await isLearnishRunning(server.address().port)).toBe(true);
    } finally {
      await closeAll(server);
    }
  });

  it('ignores other programs on the port', async () => {
    const other = await serve((req, res) => res.end(JSON.stringify({ app: 'something-else' })));
    const html = await serve((req, res) => res.end('<html>'));
    const broken = await serve((req, res) => {
      res.statusCode = 500;
      res.end('{}');
    });
    try {
      expect(await isLearnishRunning(other.address().port)).toBe(false);
      expect(await isLearnishRunning(html.address().port)).toBe(false);
      expect(await isLearnishRunning(broken.address().port)).toBe(false);
    } finally {
      await Promise.all([closeAll(other), closeAll(html), closeAll(broken)]);
    }
  });

  it('is false when nothing listens, and gives up after the time limit', async () => {
    const free = await serve(() => {});
    const { port } = free.address();
    await closeAll(free);
    expect(await isLearnishRunning(port)).toBe(false);
    const slow = await serve(() => {});
    try {
      const started = Date.now();
      expect(await isLearnishRunning(slow.address().port, fetch, 100)).toBe(false);
      expect(Date.now() - started).toBeLessThan(2000);
    } finally {
      slow.closeAllConnections();
      await closeAll(slow);
    }
  });

  it('works with an injected fetch', async () => {
    expect(await isLearnishRunning(1, async () => ({ ok: true, json: async () => ({ app: 'learnish' }) }))).toBe(true);
    expect(await isLearnishRunning(1, async () => { throw new Error('refused'); })).toBe(false);
  });
});

describe('browserCommand', () => {
  it('uses start on Windows, open on macOS and xdg-open elsewhere', () => {
    expect(browserCommand('win32', 'http://x')).toEqual({ command: 'cmd', args: ['/c', 'start', '""', 'http://x'], options: { windowsVerbatimArguments: true } });
    expect(browserCommand('darwin', 'http://x')).toEqual({ command: 'open', args: ['http://x'], options: {} });
    expect(browserCommand('linux', 'http://x')).toEqual({ command: 'xdg-open', args: ['http://x'], options: {} });
  });
});

// Windows paths are written with "/" and normalized by win32.join, as findEdge does, so the tests do not depend on escapes.
const EDGE_ENV = { 'ProgramFiles(x86)': 'C:/PF86', ProgramFiles: 'C:/PF', LOCALAPPDATA: 'C:/Users/me/AppData/Local' };
const edgeUnder = (base) => win32.join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe');
const EDGE_PATHS = [EDGE_ENV['ProgramFiles(x86)'], EDGE_ENV.ProgramFiles, EDGE_ENV.LOCALAPPDATA].map(edgeUnder);

describe('findEdge (R1)', () => {
  const existing = (...paths) => (path) => paths.includes(path);

  it('tries Program Files (x86), Program Files and the local app data, in that order', () => {
    expect(findEdge({ env: EDGE_ENV, existsSync: existing(...EDGE_PATHS) })).toBe(EDGE_PATHS[0]);
    expect(findEdge({ env: EDGE_ENV, existsSync: existing(EDGE_PATHS[1], EDGE_PATHS[2]) })).toBe(EDGE_PATHS[1]);
    expect(findEdge({ env: EDGE_ENV, existsSync: existing(EDGE_PATHS[2]) })).toBe(EDGE_PATHS[2]);
  });

  it('is null when Edge is nowhere', () => {
    expect(findEdge({ env: EDGE_ENV, existsSync: () => false })).toBeNull();
  });

  it('skips the folders whose environment variable is missing', () => {
    const asked = [];
    expect(findEdge({ env: { LOCALAPPDATA: 'C:/L' }, existsSync: (p) => { asked.push(p); return false; } })).toBeNull();
    expect(asked).toEqual([edgeUnder('C:/L')]);
    expect(findEdge({ env: {}, existsSync: () => true })).toBeNull();
  });
});

describe('appWindowCommand (R1)', () => {
  const edgePath = EDGE_PATHS[0];
  it('opens an Edge app window on Windows when Edge is there', () => {
    expect(appWindowCommand('win32', 'http://127.0.0.1:5317', { edgePath })).toEqual({ command: edgePath, args: ['--app=http://127.0.0.1:5317', '--window-size=1360,900'] });
    expect(appWindowCommand('win32', 'http://x', { edgePath, mode: 'app' }).command).toBe(edgePath);
  });

  it('falls back to the default browser without Edge, with mode browser or outside Windows', () => {
    const fallback = browserCommand('win32', 'http://x');
    expect(appWindowCommand('win32', 'http://x', { edgePath: null })).toEqual(fallback);
    expect(appWindowCommand('win32', 'http://x', { edgePath, mode: 'browser' })).toEqual(fallback);
    expect(appWindowCommand('darwin', 'http://x', { edgePath })).toEqual(browserCommand('darwin', 'http://x'));
    expect(appWindowCommand('linux', 'http://x', { edgePath })).toEqual(browserCommand('linux', 'http://x'));
    expect(appWindowCommand('win32', 'http://x')).toEqual(fallback);
  });
});

describe('openLearnish (R1)', () => {
  const fakeChild = () => Object.assign(new EventEmitter(), { unref: vi.fn() });
  const setup = (over = {}) => {
    const children = [];
    const spawnFn = vi.fn(() => { const child = fakeChild(); children.push(child); return child; });
    const log = vi.fn();
    const base = { env: {}, platform: 'win32', existsSync: (p) => p === EDGE_PATHS[0], spawnFn, log, edgeEnv: EDGE_ENV };
    return { children, spawnFn, log, open: (url = 'http://127.0.0.1:5317', extra = {}) => openLearnish(url, { ...base, ...over, ...extra }) };
  };

  it('opens the Edge app window and says so', () => {
    const { open, spawnFn, log } = setup();
    open();
    expect(spawnFn).toHaveBeenCalledTimes(1);
    expect(spawnFn.mock.calls[0][0]).toBe(EDGE_PATHS[0]);
    expect(spawnFn.mock.calls[0][1]).toEqual(['--app=http://127.0.0.1:5317', '--window-size=1360,900']);
    expect(spawnFn.mock.calls[0][2]).toMatchObject({ stdio: 'ignore', detached: true });
    expect(log).toHaveBeenCalledWith(MESSAGES.openingApp);
  });

  it('opens the default browser with LEARNISH_OPEN=browser, without any Edge message', () => {
    const { open, spawnFn, log } = setup({ env: { LEARNISH_OPEN: 'browser' } });
    open();
    expect(spawnFn.mock.calls[0][0]).toBe('cmd');
    expect(log).not.toHaveBeenCalled();
  });

  it('tells the user when Edge is missing and opens the default browser', () => {
    const { open, spawnFn, log } = setup({ existsSync: () => false });
    open();
    expect(spawnFn.mock.calls[0][0]).toBe('cmd');
    expect(log).toHaveBeenCalledWith(MESSAGES.noEdge);
  });

  it('does not talk about Edge outside Windows', () => {
    const { open, spawnFn, log } = setup({ platform: 'linux' });
    open();
    expect(spawnFn.mock.calls[0][0]).toBe('xdg-open');
    expect(log).not.toHaveBeenCalled();
  });

  it('LEARNISH_NO_BROWSER=1 wins over everything', () => {
    const { open, spawnFn } = setup({ env: { LEARNISH_NO_BROWSER: '1', LEARNISH_OPEN: 'app' } });
    expect(open()).toBeNull();
    expect(spawnFn).not.toHaveBeenCalled();
  });

  it('falls back to the default browser when spawning Edge emits an error', () => {
    const { open, spawnFn, children, log } = setup();
    open();
    children[0].emit('error', new Error('spawn failed'));
    expect(spawnFn).toHaveBeenCalledTimes(2);
    expect(spawnFn.mock.calls[1][0]).toBe('cmd');
    expect(log).toHaveBeenCalledWith(MESSAGES.noEdge);
    children[1].emit('error', new Error('no browser either')); // never throws
  });

  it('falls back when spawn itself throws', () => {
    const calls = [];
    const spawnFn = vi.fn((command) => {
      calls.push(command);
      if (command === EDGE_PATHS[0]) throw new Error('EACCES');
      return fakeChild();
    });
    openLearnish('http://x', { env: {}, platform: 'win32', existsSync: (p) => p === EDGE_PATHS[0], spawnFn, log: () => {}, edgeEnv: EDGE_ENV });
    expect(calls).toEqual([EDGE_PATHS[0], 'cmd']);
  });
});

/** A fake clock: `sleep` moves time forward, so no test waits for real. */
const fakeClock = () => {
  let time = 0;
  return { now: () => time, sleep: vi.fn(async (ms) => { time += ms; }), elapsed: () => time };
};
const scripted = (...states) => {
  const queue = [...states];
  return vi.fn(async () => (queue.length > 1 ? queue.shift() : queue[0]));
};

describe('waitForInstance (lock-aware)', () => {
  it('returns running as soon as the other instance answers, on the port it answers on', async () => {
    const clock = fakeClock();
    const answers = [false, false, true];
    const isRunning = vi.fn(async () => answers.shift());
    const result = await waitForInstance(5317, { isRunning, inspectLock: scripted({ state: 'starting' }), ...clock });
    expect(result).toEqual({ outcome: 'running', port: 5317 });
    expect(clock.sleep).toHaveBeenCalledTimes(2);
  });

  it('follows the port the holder records in its lock while it boots', async () => {
    const clock = fakeClock();
    const isRunning = vi.fn(async (port) => port === 6200);
    const result = await waitForInstance(5317, { isRunning, inspectLock: scripted({ state: 'starting' }, { state: 'starting', port: 6200 }), ...clock });
    expect(result).toEqual({ outcome: 'running', port: 6200 });
    expect(isRunning.mock.calls.map(([port]) => port)).toEqual([5317, 5317, 6200]);
  });

  it('when the holder dies mid-wait (the lock is free or stale) it returns free so the launcher starts by itself', async () => {
    for (const gone of ['free', 'stale']) {
      const clock = fakeClock();
      const result = await waitForInstance(5317, { isRunning: async () => false, inspectLock: scripted({ state: 'starting' }, { state: 'starting' }, { state: gone }), ...clock });
      expect(result).toEqual({ outcome: 'free' });
      expect(clock.sleep).toHaveBeenCalledTimes(2);
    }
  });

  it('keeps waiting beyond three minutes while the holder keeps refreshing (fake clock)', async () => {
    const clock = fakeClock();
    const isRunning = vi.fn(async () => clock.elapsed() >= 5 * 60_000); // it finishes booting after five minutes
    const result = await waitForInstance(5317, { isRunning, inspectLock: scripted({ state: 'starting' }), ...clock });
    expect(result.outcome).toBe('running');
    expect(clock.elapsed()).toBeGreaterThanOrEqual(5 * 60_000);
  });

  it('stops at a hard cap of about ten minutes with the timeout outcome', async () => {
    const clock = fakeClock();
    const result = await waitForInstance(5317, { isRunning: async () => false, inspectLock: scripted({ state: 'alive' }), ...clock });
    expect(result).toEqual({ outcome: 'timeout' });
    expect(clock.elapsed()).toBeGreaterThanOrEqual(600_000);
    expect(clock.elapsed()).toBeLessThan(610_000);
  });

  it('stops at a deadline it is given instead of starting its own ten minutes (M3)', async () => {
    const clock = fakeClock();
    await clock.sleep(590_000);
    const result = await waitForInstance(5317, { isRunning: async () => false, inspectLock: scripted({ state: 'alive' }), ...clock, deadline: 600_000 });
    expect(result).toEqual({ outcome: 'timeout' });
    expect(clock.elapsed()).toBeLessThan(601_000);
    const late = await waitForInstance(5317, { isRunning: async () => false, inspectLock: scripted({ state: 'alive' }), ...clock, deadline: 1_000 });
    expect(late).toEqual({ outcome: 'timeout' }); // already past: it does not wait at all
  });

  it('inspects the lock with the configured port, not the one it follows, so inspection and acquisition agree (M4)', async () => {
    const inspect = vi.fn(async () => ({ state: 'free' }));
    const result = await waitForInstance(6123, { dataDir: 'D', lockPort: 5400, isRunning: async () => false, inspect, ...fakeClock() });
    expect(result).toEqual({ outcome: 'free' });
    expect(inspect).toHaveBeenCalledWith('D', { port: 5400 });
  });

  it('inspects with the port it was given when no configured port is passed', async () => {
    const inspect = vi.fn(async () => ({ state: 'free' }));
    await waitForInstance(6123, { dataDir: 'D', isRunning: async () => false, inspect, ...fakeClock() });
    expect(inspect).toHaveBeenCalledWith('D', { port: 6123 });
  });

  it('gives up with unreadable after a few unreadable lock reads in a row', async () => {
    const clock = fakeClock();
    const inspectLock = scripted({ state: 'unreadable' });
    const result = await waitForInstance(5317, { isRunning: async () => false, inspectLock, ...clock });
    expect(result).toEqual({ outcome: 'unreadable' });
    expect(inspectLock.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(inspectLock.mock.calls.length).toBeLessThanOrEqual(10);
  });

  it('an unreadable read that goes away resets the count', async () => {
    const clock = fakeClock();
    const unreadable = { state: 'unreadable' };
    const inspectLock = scripted(unreadable, unreadable, unreadable, { state: 'starting' }, unreadable, unreadable, unreadable, { state: 'free' });
    expect(await waitForInstance(5317, { isRunning: async () => false, inspectLock, ...clock })).toEqual({ outcome: 'free' });
  });

  it('says once that it is waiting, only when the holder did not answer at first', async () => {
    const onWaiting = vi.fn();
    const answers = [false, false, true];
    await waitForInstance(5317, { isRunning: async () => answers.shift(), inspectLock: scripted({ state: 'starting' }), ...fakeClock(), onWaiting });
    expect(onWaiting).toHaveBeenCalledTimes(1);
    const quiet = vi.fn();
    await waitForInstance(5317, { isRunning: async () => true, inspectLock: scripted({ state: 'starting' }), ...fakeClock(), onWaiting: quiet });
    expect(quiet).not.toHaveBeenCalled();
  });

  it('inspects the lock of the data folder it is given by default', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'learnish-wait-'));
    try {
      expect(await waitForInstance(5317, { dataDir: dir, isRunning: async () => false, ...fakeClock() })).toEqual({ outcome: 'free' }); // no lock file
    } finally {
      removeTempDir(dir);
    }
  });
});

describe('main() after LEARNISH_ALREADY_RUNNING', () => {
  const alreadyRunning = (port) => Object.assign(new Error('running'), { code: 'LEARNISH_ALREADY_RUNNING', ...(port ? { port } : {}) });
  const fakeServer = { url: 'http://127.0.0.1:5400', report: { counts: { questions: 3 } }, contentReport: { errorCount: 0 }, config: { dataDir: 'D' }, close: async () => {} };
  /** `starts` is what each call of startServer does: an error to throw or a server to return. `outcomes` are what each wait returns. */
  const run = async ({ starts, outcomes = [], env = {}, clock = fakeClock(), advance = 0, waitWith }) => {
    const waits = [...outcomes];
    const wait = waitWith ?? vi.fn(async (_port, { onWaiting } = {}) => {
      onWaiting?.();
      if (advance > 0) await clock.sleep(advance); // time that passes while it waits
      return waits.shift();
    });
    const open = vi.fn();
    const shutdown = vi.fn();
    const queue = [...starts];
    const startServer = vi.fn(async () => {
      const next = queue.shift();
      if (next instanceof Error) throw next;
      return typeof next === 'function' ? next() : next;
    });
    const logs = [];
    const errors = [];
    const log = vi.spyOn(console, 'log').mockImplementation((m) => logs.push(m));
    const err = vi.spyOn(console, 'error').mockImplementation((m) => errors.push(m));
    try {
      const code = await main(env, { isRunning: async () => false, installNeeded: () => false, buildNeeded: () => false, loadServer: async () => ({ startServer }), wait, open, shutdown, sleep: clock.sleep, now: clock.now });
      return { code, wait, open, logs, errors, startServer, shutdown, clock };
    } finally {
      log.mockRestore();
      err.mockRestore();
    }
  };

  it('waits on the holder port, opens the address it answers on and only then says it was already open', async () => {
    const { code, wait, open, logs } = await run({ starts: [alreadyRunning(6123)], outcomes: [{ outcome: 'running', port: 6123 }], env: { LEARNISH_PORT: '5400' } });
    expect(code).toBe(0);
    expect(wait.mock.calls[0][0]).toBe(6123);
    expect(wait.mock.calls[0][1].dataDir).toEqual(expect.any(String));
    expect(open).toHaveBeenCalledWith('http://127.0.0.1:6123', expect.anything());
    expect(logs).toContain(MESSAGES.waitingToStart);
    expect(logs).toContain(MESSAGES.alreadyRunning);
  });

  it('falls back to its own port when the holder did not record one', async () => {
    const { code, wait, open } = await run({ starts: [alreadyRunning()], outcomes: [{ outcome: 'running', port: 5400 }], env: { LEARNISH_PORT: '5400' } });
    expect(code).toBe(0);
    expect(wait.mock.calls[0][0]).toBe(5400);
    expect(open).toHaveBeenCalledWith('http://127.0.0.1:5400', expect.anything());
  });

  it('starts by itself when the holder died while it waited, without telling the user it was already open', async () => {
    const { code, startServer, open, logs, errors, shutdown } = await run({ starts: [alreadyRunning(6123), fakeServer], outcomes: [{ outcome: 'free' }] });
    expect(code).toBeNull(); // a normal first start: the server keeps running
    expect(startServer).toHaveBeenCalledTimes(2);
    expect(logs).not.toContain(MESSAGES.alreadyRunning);
    expect(logs.some((line) => line.includes(MESSAGES.ready('http://127.0.0.1:5400', 'D')))).toBe(true);
    expect(open).toHaveBeenCalledWith('http://127.0.0.1:5400', expect.anything());
    expect(errors).toEqual([]);
    expect(shutdown).toHaveBeenCalledTimes(1);
  });

  it('does not loop forever when the lock keeps flipping between free and taken, and says it could not take the lock (not that it waited)', async () => {
    const { code, errors, startServer, clock } = await run({ starts: Array.from({ length: 20 }, () => alreadyRunning(6123)), outcomes: Array.from({ length: 20 }, () => ({ outcome: 'free' })) });
    expect(code).toBe(1);
    expect(errors).toEqual([MESSAGES.restartsExhausted]);
    expect(errors).not.toContain(MESSAGES.waitTimeout);
    expect(startServer).toHaveBeenCalledTimes(5);
    expect(clock.elapsed()).toBe(7500); // growing pauses between the restarts: 0.5 + 1 + 2 + 4 seconds
  });

  it('on the last attempt it still looks once more and follows a holder that answers instead of telling to delete the lock (F1)', async () => {
    const starts = Array.from({ length: 5 }, () => alreadyRunning(6123));
    const outcomes = [...Array.from({ length: 4 }, () => ({ outcome: 'free' })), { outcome: 'running', port: 6123 }];
    const { code, errors, wait, open } = await run({ starts, outcomes });
    expect(code).toBe(0);
    expect(wait).toHaveBeenCalledTimes(5);
    expect(errors).toEqual([]);
    expect(open).toHaveBeenCalledWith('http://127.0.0.1:6123', expect.anything());
  });

  it('on the last attempt a holder that is still starting ends in the timeout message, not in the delete-the-lock one (F1)', async () => {
    const starts = Array.from({ length: 5 }, () => alreadyRunning(6123));
    const outcomes = [...Array.from({ length: 4 }, () => ({ outcome: 'free' })), { outcome: 'timeout' }];
    const { code, errors } = await run({ starts, outcomes });
    expect(code).toBe(1);
    expect(errors).toEqual([MESSAGES.waitTimeout]);
  });

  it('pauses 0.5, 1, 2 and 4 seconds when the lock inspects as stale on every restart (F5)', async () => {
    const clock = fakeClock();
    const waitWith = (port, options) => waitForInstance(port, { ...options, isRunning: async () => false, inspectLock: async () => ({ state: 'stale' }), sleep: clock.sleep, now: clock.now });
    const { code, errors, startServer } = await run({ starts: Array.from({ length: 5 }, () => alreadyRunning(6123)), clock, waitWith });
    expect(code).toBe(1);
    expect(errors).toEqual([MESSAGES.restartsExhausted]);
    expect(startServer).toHaveBeenCalledTimes(5);
    expect(clock.sleep.mock.calls.map(([ms]) => ms)).toEqual([500, 1000, 2000, 4000]);
  });

  it('does not restart in a loop on a real old-format lock (pid only, no port) whose holder answers on the configured port (M4)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'learnish-oldlock-'));
    try {
      const file = join(dir, 'learnish.lock');
      writeFileSync(file, '4242'); // the old format: just the pid
      const hourAgo = (Date.now() - 3_600_000) / 1000;
      utimesSync(file, hourAgo, hourAgo);
      const probes = { isAlive: () => true, checkHealth: async (port) => port === 5400, sleep: async () => {}, uptimeSeconds: () => 10 * 3600 };
      const clock = fakeClock();
      const waitWith = (port, options) => waitForInstance(port, {
        ...options, dataDir: dir, isRunning: async () => false, sleep: clock.sleep, now: clock.now,
        inspect: (folder, inspectOptions) => inspectInstanceLock(folder, { ...inspectOptions, ...probes }),
      });
      const acquire = () => acquireInstanceLock(dir, { port: 5400, ...probes });
      const { code, errors, startServer } = await run({ starts: [acquire, acquire, acquire, acquire, acquire], env: { LEARNISH_PORT: '5400' }, clock, waitWith });
      expect(startServer).toHaveBeenCalledTimes(1); // it waits for the holder instead of restarting
      expect(code).toBe(1);
      expect(errors).toEqual([MESSAGES.waitTimeout]);
    } finally {
      removeTempDir(dir);
    }
  });

  it('pauses a little longer before each restart so a transient antivirus hold can clear', async () => {
    const { clock } = await run({ starts: Array.from({ length: 5 }, () => alreadyRunning(6123)), outcomes: Array.from({ length: 5 }, () => ({ outcome: 'free' })) });
    expect(clock.sleep.mock.calls.map(([ms]) => ms)).toEqual([500, 1000, 2000, 4000]);
  });

  it('shares ONE deadline across every wait, so the ten minutes are not granted again for each restart (M3)', async () => {
    const { wait, clock } = await run({
      starts: [alreadyRunning(6123), alreadyRunning(6123), alreadyRunning(6123), fakeServer],
      outcomes: Array.from({ length: 3 }, () => ({ outcome: 'free' })),
      advance: 200_000,
    });
    const deadlines = wait.mock.calls.map(([, options]) => options.deadline);
    expect(deadlines).toHaveLength(3);
    expect(deadlines[0]).toBe(MAX_WAIT_MS); // the clock starts at 0 on the first wait
    expect(new Set(deadlines).size).toBe(1);
    expect(clock.elapsed()).toBeGreaterThan(MAX_WAIT_MS); // later waits start after the deadline already passed
  });

  it('tells the user who runs out of time that they waited, once the shared deadline passed', async () => {
    const { code, errors } = await run({ starts: [alreadyRunning(6123)], outcomes: [{ outcome: 'timeout' }] });
    expect(code).toBe(1);
    expect(errors).toEqual([MESSAGES.waitTimeout]);
  });

  it('gives the wait the launcher configured port to inspect the lock with (M4)', async () => {
    const { wait } = await run({ starts: [alreadyRunning(6123)], outcomes: [{ outcome: 'running', port: 6123 }], env: { LEARNISH_PORT: '5400' } });
    expect(wait.mock.calls[0][1].lockPort).toBe(5400);
  });

  it('exits 1 with its own message when the lock file cannot be read, and never tells to delete it before asking to close other windows', async () => {
    const { code, open, errors } = await run({ starts: [alreadyRunning(6123)], outcomes: [{ outcome: 'unreadable' }] });
    expect(code).toBe(1);
    expect(open).not.toHaveBeenCalled();
    expect(errors).toEqual([MESSAGES.lockUnreadable]);
    expect(MESSAGES.lockUnreadable).toContain('data\\learnish.lock');
    expect(MESSAGES.lockUnreadable.indexOf('Cierra')).toBeLessThan(MESSAGES.lockUnreadable.indexOf('borra'));
  });

  it('exits 1 with an honest timeout message that does not tell to delete the lock', async () => {
    const { code, open, errors } = await run({ starts: [alreadyRunning(6123)], outcomes: [{ outcome: 'timeout' }] });
    expect(code).toBe(1);
    expect(open).not.toHaveBeenCalled();
    expect(errors).toEqual([MESSAGES.waitTimeout]);
    // a timeout cannot know the cause (a window or a hung process), so the text names neither as a fact
    expect(MESSAGES.waitTimeout).toMatch(/^LEARNISH lleva mucho tiempo sin responder: otra ventana o un proceso de LEARNISH sigue usando data\\learnish\.lock\./);
    expect(MESSAGES.waitTimeout).not.toContain('arrancando en otra ventana');
    expect(MESSAGES.waitTimeout).toContain('Administrador de tareas');
    // the way out (a hung process or a reused pid) is conditioned on no LEARNISH window being open
    expect(MESSAGES.waitTimeout).toMatch(/si no hay ninguna ventana de LEARNISH abierta, cierra los procesos de LEARNISH que queden \(Administrador de tareas, «Node\.js»\), borra data\\learnish\.lock y vuelve a abrir LEARNISH/i);
    expect(MESSAGES.waitTimeout.indexOf('borra data')).toBeGreaterThan(MESSAGES.waitTimeout.search(/si no hay ninguna/i));
  });

  it('maps EACCES and EROFS to the permissions message (F3)', async () => {
    for (const code of ['EACCES', 'EROFS']) {
      const denied = Object.assign(new Error(code), { code, learnishLock: true });
      const { code: exit, errors, wait } = await run({ starts: [denied] });
      expect(exit).toBe(1);
      expect(wait).not.toHaveBeenCalled();
      expect(errors).toEqual([MESSAGES.lockNotWritable]);
    }
    expect(MESSAGES.lockNotWritable).toContain('carpeta data');
    expect(MESSAGES.lockNotWritable).toContain('otro usuario de Windows');
  });

  it('maps EPERM and EBUSY to a message that names both causes: a hold and missing permissions (F3)', async () => {
    for (const code of ['EPERM', 'EBUSY']) {
      const held = Object.assign(new Error(code), { code, learnishLock: true });
      const { code: exit, errors, wait } = await run({ starts: [held] });
      expect(exit).toBe(1);
      expect(wait).not.toHaveBeenCalled();
      expect(errors).toEqual([MESSAGES.lockBusy]);
    }
    expect(MESSAGES.lockBusy).toContain('antivirus');
    expect(MESSAGES.lockBusy).toContain('permiso');
    expect(MESSAGES.lockBusy).toContain('data\\learnish.lock');
  });

  it('gives any other lock failure a neutral message with the code and the path (F3)', async () => {
    for (const code of ['ENOSPC', 'ENAMETOOLONG', 'EMFILE']) {
      const { errors } = await run({ starts: [Object.assign(new Error(code), { code, learnishLock: true })] });
      expect(errors).toEqual([MESSAGES.lockFailed(code)]);
      expect(errors[0]).toContain(`(${code})`);
      expect(errors[0]).toContain('data\\learnish.lock');
      expect(errors[0]).not.toContain('permisos');
      expect(errors[0]).not.toContain('otro usuario');
      expect(errors[0]).not.toMatch(/\bborra\b/);
      expect(errors[0]).toMatch(/^No se ha podido usar data\\learnish\.lock/);
      expect(/espacio/.test(errors[0])).toBe(code === 'ENOSPC'); // the disk-space hint only for ENOSPC
      expect(errors[0].match(/Comprueba/g)).toHaveLength(1); // one sentence of advice, never "Comprueba ... Comprueba ..."
    }
    expect(MESSAGES.lockFailed('ENOSPC')).toContain('(ENOSPC). Comprueba que queda espacio libre en el disco y que la carpeta data es accesible, y vuelve a abrir LEARNISH.');
    expect(MESSAGES.lockFailed(undefined)).toContain('error desconocido');
    expect(MESSAGES.lockFailed(undefined)).not.toContain('espacio');
  });

  it('words every launcher lock message in the same voice (X5)', () => {
    for (const text of [MESSAGES.lockUnreadable, MESSAGES.lockNotWritable, MESSAGES.lockBusy, MESSAGES.lockFailed('EIO'), MESSAGES.restartsExhausted]) {
      expect(text).toMatch(/^No se ha podido /);
    }
  });

  it('never tells to delete the lock unless it is conditioned on no LEARNISH window being open', () => {
    for (const text of [MESSAGES.lockBusy, MESSAGES.restartsExhausted, MESSAGES.lockUnreadable, MESSAGES.waitTimeout]) {
      expect(text).toMatch(/si no hay ninguna (ventana de LEARNISH )?abierta/i);
      expect(text.indexOf('borra')).toBeGreaterThan(text.search(/si no hay ninguna/i));
    }
    expect(MESSAGES.restartsExhausted).toContain('data\\learnish.lock');
    expect(MESSAGES.restartsExhausted).not.toContain('10 minutos');
  });

  it('keeps the other failures as they were', async () => {
    const { code, errors } = await run({ starts: [Object.assign(new Error('busy'), { code: 'EADDRINUSE' })] });
    expect(code).toBe(1);
    expect(errors).toContain(MESSAGES.portBusy(5317));
    await expect(run({ starts: [new Error('boom')] })).rejects.toThrow('boom');
  });
});

describe('messages', () => {
  it('has the texts of ARCHITECTURE §9.2', () => {
    expect(MESSAGES.header).toBe('LEARNISH 2.1 · tu entrenador del B2 First');
    expect(MESSAGES.openingApp).toBe('Abriendo Learnish en su propia ventana…');
    expect(MESSAGES.noEdge).toBe('No encuentro Microsoft Edge: lo abro en tu navegador.');
    expect(MESSAGES.nodeTooOld('20.1.0')).toBe('Necesitas Node 22.12 o superior (tienes 20.1.0).');
    expect(MESSAGES.alreadyRunning).toBe('LEARNISH ya estaba abierto. Te lo enseño en el navegador.');
    expect(MESSAGES.installing).toContain('solo la primera vez');
    expect(MESSAGES.building).toBe('Preparando la app…');
    expect(MESSAGES.database(412)).toBe('Base de datos al día · 412 preguntas cargadas');
    expect(MESSAGES.bye).toBe('Hasta pronto. Tu progreso está guardado.');
  });

  it('has distinct Spanish messages for an unreadable lock, a lock that cannot be written and a wait that ran out', () => {
    expect(MESSAGES.lockUnreadable).toContain('antivirus');
    expect(MESSAGES.lockNotWritable).toContain('Revisa sus permisos');
    expect(MESSAGES.waitTimeout).not.toContain('10 minutos'); // the deadline is shared: it cannot claim how long this holder took
    expect(MESSAGES.waitTimeout).toContain('mucho tiempo sin responder');
    expect(MESSAGES).not.toHaveProperty('holderSilent');
  });

  it('explains how to change the port when it is busy', () => {
    const text = MESSAGES.portBusy(5317);
    expect(text).toContain('El puerto 5317 lo está usando otro programa');
    expect(text).toContain('set LEARNISH_PORT=5320');
    expect(text).toContain('LEARNISH.bat');
  });

  it('shows the address and the data folder when ready', () => {
    const text = MESSAGES.ready('http://127.0.0.1:5317', 'C:\\learnish\\data');
    expect(text).toContain('✔ LEARNISH está en marcha en http://127.0.0.1:5317');
    expect(text).toContain('Deja esta ventana abierta');
    expect(text).toContain('C:\\learnish\\data');
    expect(MESSAGES.contentWarning(3)).toContain('3 problemas');
  });
});

describe('LEARNISH.bat', () => {
  const bytes = readFileSync(join(REPO, 'LEARNISH.bat'));
  const text = bytes.toString('latin1');

  it('uses CRLF line endings only', () => {
    expect(text.includes('\r\n')).toBe(true);
    expect(text.replace(/\r\n/g, '').includes('\n')).toBe(false);
    expect(text.replace(/\r\n/g, '').includes('\r')).toBe(false);
  });

  it('has no accents or non-ASCII characters', () => {
    expect([...bytes].every((b) => b < 128)).toBe(true);
  });

  it('matches ARCHITECTURE §9.1', () => {
    expect(text.split('\r\n')).toEqual([
      '@echo off', 'setlocal', 'title LEARNISH', 'cd /d "%~dp0"', 'where node >nul 2>nul', 'if errorlevel 1 (', '  echo.',
      '  echo   [LEARNISH] No encuentro Node.js en este PC.',
      '  echo   Instala Node.js 24 LTS desde https://nodejs.org y vuelve a abrir este archivo.',
      '  echo.', '  pause', '  exit /b 1', ')',
      'node --disable-warning=ExperimentalWarning scripts\\launch.mjs %*',
      'if errorlevel 1 (', '  echo.', '  echo   [LEARNISH] Algo ha fallado. Lee el mensaje de arriba.', '  pause', ')', 'endlocal', '',
    ]);
  });
});

describe('launcherLog', () => {
  it('prints warnings and errors and keeps info quiet', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      launcherLog.warn('aviso');
      launcherLog.error('fallo');
      launcherLog.info('nota');
      expect(warn).toHaveBeenCalledWith('aviso');
      expect(error).toHaveBeenCalledWith('fallo');
      expect(out).not.toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
    }
  });
});
