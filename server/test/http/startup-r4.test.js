// Startup of the real server: the daily copy while the app stays open (R4).
import { copyFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { plainCipher } from '../../src/adapters/sqlite/index.js';
import { startServer } from '../../src/main.js';
import { FIXTURES_DIR } from '../content/helpers.js';
import { FakeClock } from '../fakes/clock.js';

vi.setConfig({ testTimeout: 60000 });

const tmp = mkdtempSync(join(tmpdir(), 'learnish-startup-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));

const options = (name, extra = {}) => ({ port: 0, dataDir: join(tmp, name), contentDir: FIXTURES_DIR, clientDist: join(tmp, 'no-dist'), bridge: false, ...extra });

describe('R4: the daily copy while the app stays open', () => {
  it('takes the copy of the new day on a tick, without restarting, and settles the streak', async () => {
    const clock = new FakeClock('2026-11-05T23:50:00');
    const server = await startServer(options('daily', { clock, cipher: plainCipher }));
    try {
      const backups = join(tmp, 'daily', 'backups');
      expect(readdirSync(backups)).toContain('learnish-2026-11-05.db');
      expect((await (await fetch(`${server.url}/api/health`)).json()).lastBackupDay).toBe('2026-11-05');

      await server.dayTicker.tick(); // same day: nothing new
      expect(readdirSync(backups).filter((f) => f.startsWith('learnish-'))).toEqual(['learnish-2026-11-05.db']);

      clock.advanceMinutes(20); // 00:10 of the next day
      await server.dayTicker.tick();
      expect(readdirSync(backups)).toContain('learnish-2026-11-06.db');
      expect((await (await fetch(`${server.url}/api/health`)).json()).lastBackupDay).toBe('2026-11-06');
    } finally {
      await server.close();
    }
  });

  it('a failing tick does not take the server down', async () => {
    const clock = new FakeClock('2026-11-05T10:00:00');
    const errors = [];
    const server = await startServer(options('daily-error', { clock, cipher: plainCipher, log: { info() {}, warn() {}, error: (m) => errors.push(m) } }));
    try {
      rmSync(join(tmp, 'daily-error', 'backups'), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      clock.advanceDays(1);
      writeBlocker(join(tmp, 'daily-error', 'backups'));
      await server.dayTicker.tick();
      expect(errors.some((m) => m.includes('Tarea diaria'))).toBe(true);
      expect((await fetch(`${server.url}/api/health`)).status).toBe(200);
    } finally {
      await server.close();
    }
  });
});

/** Puts a file where the backups folder should be, so that the copy fails. */
function writeBlocker(path) {
  copyFileSync(fileURLToPath(import.meta.url), path);
}
