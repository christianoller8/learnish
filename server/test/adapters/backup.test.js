import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { backupDatabase } from '../../src/adapters/sqlite/backup.js';
import { openDatabase } from '../../src/adapters/sqlite/driver.js';
import { migrate } from '../../src/adapters/sqlite/migrate.js';
import { availableDrivers } from './drivers.js';

const drivers = await availableDrivers();

describe.each(drivers)('backupDatabase (%s)', (driver) => {
  let root;
  let dir;
  let db;
  const opened = [];

  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), 'learnish-backup-'));
    dir = join(root, 'backups');
    db = await openDatabase({ filename: join(root, 'live.db'), driver });
    migrate(db);
    db.prepare("INSERT INTO app_kv (key, value) VALUES ('marker', 'kept')").run();
  });
  afterEach(() => {
    db.close();
    while (opened.length) opened.pop().close();
    rmSync(root, { recursive: true, force: true });
  });

  const days = (n) => `2026-11-${String(n).padStart(2, '0')}`;

  it('writes the daily copy, a usable database, and remembers the day', async () => {
    const path = backupDatabase({ db, dir, label: 'daily', today: '2026-11-05' });
    expect(path).toBe(join(dir, 'learnish-2026-11-05.db'));
    expect(existsSync(path)).toBe(true);
    const copy = await openDatabase({ filename: path, driver });
    opened.push(copy);
    expect(copy.prepare("SELECT value FROM app_kv WHERE key = 'marker'").get()).toEqual({ value: 'kept' });
    expect(db.prepare("SELECT value FROM app_kv WHERE key = 'last_backup_day'").get()).toEqual({ value: '2026-11-05' });
  });

  it('skips the daily copy when it was already made today', () => {
    expect(backupDatabase({ db, dir, label: 'daily', today: '2026-11-05' })).not.toBeNull();
    expect(backupDatabase({ db, dir, label: 'daily', today: '2026-11-05' })).toBeNull();
    expect(readdirSync(dir)).toEqual(['learnish-2026-11-05.db']);
  });

  it('keeps only the 7 most recent daily copies', () => {
    for (let n = 1; n <= 9; n += 1) backupDatabase({ db, dir, label: 'daily', today: days(n) });
    expect(readdirSync(dir).sort()).toEqual([3, 4, 5, 6, 7, 8, 9].map((n) => `learnish-${days(n)}.db`));
  });

  it('honours a custom keep', () => {
    for (let n = 1; n <= 4; n += 1) backupDatabase({ db, dir, label: 'daily', today: days(n), keep: 2 });
    expect(readdirSync(dir).sort()).toEqual([`learnish-${days(3)}.db`, `learnish-${days(4)}.db`]);
  });

  it('never deletes files it does not own', () => {
    backupDatabase({ db, dir, label: 'daily', today: days(1), keep: 1 });
    writeFileSync(join(dir, 'notes.txt'), 'mine');
    backupDatabase({ db, dir, label: 'daily', today: days(2), keep: 1 });
    expect(readdirSync(dir).sort()).toEqual([`learnish-${days(2)}.db`, 'notes.txt']);
  });

  it('writes a pre-migration copy named after the schema version', () => {
    const path = backupDatabase({ db, dir, label: 'pre-migration', today: '2026-11-05', now: Date.UTC(2026, 10, 5, 14, 30, 15) });
    expect(path).toBe(join(dir, 'pre-migration-v1-20261105T143015Z.db'));
    expect(existsSync(path)).toBe(true);
  });

  it('does not clobber an existing pre-migration copy with the same timestamp', () => {
    const args = { db, dir, label: 'pre-migration', today: '2026-11-05', now: 1_000_000 };
    const first = backupDatabase(args);
    const second = backupDatabase(args);
    expect(second).not.toBe(first);
    expect(existsSync(first) && existsSync(second)).toBe(true);
  });

  it('does not mark the daily day when making a pre-migration copy', () => {
    backupDatabase({ db, dir, label: 'pre-migration', today: '2026-11-05' });
    expect(db.prepare("SELECT value FROM app_kv WHERE key = 'last_backup_day'").get()).toBeUndefined();
  });

  it('rejects an unknown label', () => {
    expect(() => backupDatabase({ db, dir, label: 'weekly', today: '2026-11-05' })).toThrow(/label/);
  });
});
