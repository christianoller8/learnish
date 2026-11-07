// The factories that main.js imports (ARCHITECTURE §3.1), wired together as the composition root does.
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAnthropicClient } from '../../src/adapters/anthropic/index.js';
import { loadContent } from '../../src/adapters/content/index.js';
import { backupDatabase, createSqliteAdapters, hasPendingMigrations, migrate, openDatabase } from '../../src/adapters/sqlite/index.js';
import { createClientErrorLog, createRecordingStorage } from '../../src/adapters/storage/index.js';
import { FIXTURE_CONTENT_DIR, fixtureBundle } from '../contracts/support.js';
import { availableDrivers } from './drivers.js';
import { createTestClock } from './harness.js';

vi.setConfig({ testTimeout: 30_000 });
fixtureBundle();

const drivers = await availableDrivers();
const roots = [];
const dbs = [];
afterEach(() => {
  while (dbs.length) dbs.pop().close();
  while (roots.length) rmSync(roots.pop(), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

describe('public entry points', () => {
  it('export the factories with the signatures of §3.1', () => {
    expect(typeof openDatabase).toBe('function');
    expect(typeof migrate).toBe('function');
    expect(typeof backupDatabase).toBe('function');
    expect(typeof createSqliteAdapters).toBe('function');
    expect(typeof loadContent).toBe('function');
    expect(typeof createRecordingStorage).toBe('function');
    expect(typeof createClientErrorLog).toBe('function');
    expect(typeof createAnthropicClient).toBe('function');
    const client = createAnthropicClient();
    expect(Object.keys(client).sort()).toEqual(['explainMistake', 'generateTask', 'reviewSpeaking', 'reviewWriting', 'testKey']);
  });
});

describe.each(drivers)('startup sequence on a database file (%s)', (driver) => {
  it('opens, backs up before migrating, migrates, loads content and backs up daily', async () => {
    const root = mkdtempSync(join(tmpdir(), 'learnish-boot-'));
    roots.push(root);
    const filename = join(root, 'learnish.db');
    const backups = join(root, 'backups');
    const clock = createTestClock();

    // First boot: nothing to back up before migrating, as the database is new.
    let db = await openDatabase({ filename, driver });
    dbs.push(db);
    expect(db.driverName).toBe(driver);
    expect(hasPendingMigrations(db)).toBe(true);
    expect(migrate(db).applied).toEqual(['001_initial.sql', '002_v21.sql']);
    let adapters = createSqliteAdapters(db, { clock });
    expect(loadContent({ contentDir: FIXTURE_CONTENT_DIR, adapters, clock }).reloaded).toBe(true);
    adapters.profile.update({ name: 'Chris' }, clock.now());
    adapters.xp.insert({ source: 'question_first', amount: 10, refType: null, refId: null, idempotencyKey: 'a:1', occurredAt: clock.now(), dayKey: clock.today() });
    expect(backupDatabase({ db, dir: backups, label: 'daily', today: clock.today() })).toBe(join(backups, 'learnish-2026-11-05.db'));
    db.close();
    dbs.pop();

    // Second boot: the user data is still there, nothing is pending, content is unchanged, the daily copy is skipped.
    db = await openDatabase({ filename, driver });
    dbs.push(db);
    expect(hasPendingMigrations(db)).toBe(false);
    adapters = createSqliteAdapters(db, { clock });
    expect(adapters.profile.get().name).toBe('Chris');
    expect(adapters.xp.total()).toBe(10);
    expect(loadContent({ contentDir: FIXTURE_CONTENT_DIR, adapters, clock }).reloaded).toBe(false);
    expect(backupDatabase({ db, dir: backups, label: 'daily', today: clock.today() })).toBeNull();
    expect(readdirSync(backups)).toEqual(['learnish-2026-11-05.db']);
    expect(existsSync(join(root, 'learnish.db'))).toBe(true);
  });
});
