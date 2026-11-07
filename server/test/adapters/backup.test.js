import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { backupDatabase, scrubBackupSecrets } from '../../src/adapters/sqlite/backup.js';
import { openDatabase } from '../../src/adapters/sqlite/driver.js';
import { migrate } from '../../src/adapters/sqlite/migrate.js';
import { availableDrivers } from './drivers.js';
import { removeTempDir } from '../support/temp-dir.js';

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
    removeTempDir(root);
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
    expect(path).toBe(join(dir, 'pre-migration-v2-20261105T143015Z.db'));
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

const KEY = 'sk-ant-api03-SCRUB-ME-abcdefghijklmnop';

const containsKey = (path) => readFileSync(path).includes(Buffer.from(KEY));

describe.each(drivers)('scrubBackupSecrets (%s)', (driver) => {
  let root;
  let dir;
  const open = ({ filename }) => openDatabase({ filename, driver });
  const scrub = (extra = {}) => scrubBackupSecrets({ dir, openDatabase: open, ...extra });

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'learnish-scrub-'));
    dir = join(root, 'backups');
    mkdirSync(dir, { recursive: true });
  });
  afterEach(() => removeTempDir(root));

  /** A backup written the way a v1 database looked: `app_secret` without the `cipher` column. */
  async function oldBackup(name, { withKey = true } = {}) {
    const file = join(dir, name);
    const db = await open({ filename: file });
    db.exec('CREATE TABLE app_secret (name TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)');
    db.exec('CREATE TABLE app_kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    db.prepare("INSERT INTO app_kv (key, value) VALUES ('marker', 'kept')").run();
    if (withKey) db.prepare("INSERT INTO app_secret (name, value, updated_at) VALUES ('anthropic_api_key', @key, 1)").run({ key: KEY });
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.close();
    return file;
  }

  /** A current backup: `app_secret` with `cipher`. */
  async function currentBackup(name, cipher, value) {
    const file = join(dir, name);
    const db = await open({ filename: file });
    migrate(db);
    db.prepare("INSERT INTO app_secret (name, value, cipher, last4, updated_at) VALUES ('anthropic_api_key', @value, @cipher, 'mnop', 1)").run({ value, cipher });
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.close();
    return file;
  }

  it('removes a plaintext key from a backup made before v2.1, bytes included', async () => {
    const file = await oldBackup('pre-migration-v1-20261105T143015Z.db');
    expect(containsKey(file)).toBe(true);
    expect(await scrub()).toEqual([file]);
    expect(containsKey(file)).toBe(false);
    expect(readdirSync(dir)).toEqual(['pre-migration-v1-20261105T143015Z.db']); // no -wal, no -shm
    const check = await open({ filename: file });
    expect(check.prepare('SELECT COUNT(*) AS n FROM app_secret').get().n).toBe(0);
    expect(check.prepare("SELECT value FROM app_kv WHERE key = 'marker'").get()).toEqual({ value: 'kept' });
    check.close();
  });

  it('reports progress before each backup file so the caller can keep its lock alive', async () => {
    const first = await oldBackup('pre-migration-v1-20261105T143015Z.db');
    const second = await currentBackup('learnish-2026-11-04.db', 'plain', KEY);
    const seen = [];
    await scrub({ onProgress: (file) => seen.push(file) });
    expect(seen).toEqual([first, second].sort());
  });

  it('removes a key stored with cipher plain from a current backup', async () => {
    const file = await currentBackup('learnish-2026-11-04.db', 'plain', KEY);
    expect(containsKey(file)).toBe(true);
    expect(await scrub()).toEqual([file]);
    expect(containsKey(file)).toBe(false);
  });

  it('leaves a backup with an encrypted key untouched', async () => {
    const file = await currentBackup('learnish-2026-11-04.db', 'aes-gcm', 'v1.AAAA.BBBB.CCCC');
    const before = readFileSync(file);
    expect(await scrub()).toEqual([]);
    expect(readFileSync(file).equals(before)).toBe(true);
  });

  /** A backup the way the app writes it: VACUUM INTO of a live database, which leaves a DELETE-journal file. */
  async function vacuumedBackup(name, cipher, value) {
    const live = await open({ filename: join(root, 'live.db') });
    migrate(live);
    live.prepare("INSERT INTO app_secret (name, value, cipher, last4, updated_at) VALUES ('anthropic_api_key', @value, @cipher, 'mnop', 1)").run({ value, cipher });
    const file = join(dir, name);
    live.prepare('VACUUM INTO @file').run({ file });
    live.close();
    return file;
  }
  const inspect = ({ filename }) => openDatabase({ filename, driver, wal: false });

  it('keeps the bytes of a DELETE-journal backup with an encrypted key identical and creates no sidecar', async () => {
    const file = await vacuumedBackup('learnish-2026-11-04.db', 'aes-gcm', 'v1.AAAA.BBBB.CCCC');
    const before = readFileSync(file);
    expect(await scrub({ openDatabase: inspect })).toEqual([]);
    expect(readFileSync(file).equals(before)).toBe(true);
    expect(readdirSync(dir)).toEqual(['learnish-2026-11-04.db']);
  });

  it('still scrubs a plaintext key from a DELETE-journal backup when it is opened without WAL', async () => {
    const file = await vacuumedBackup('learnish-2026-11-04.db', 'plain', KEY);
    expect(await scrub({ openDatabase: inspect })).toEqual([file]);
    expect(containsKey(file)).toBe(false);
    expect(readdirSync(dir)).toEqual(['learnish-2026-11-04.db']);
  });

  it('leaves a backup without any key untouched', async () => {
    const file = await oldBackup('learnish-2026-11-03.db', { withKey: false });
    const before = readFileSync(file);
    expect(await scrub()).toEqual([]);
    expect(readFileSync(file).equals(before)).toBe(true);
  });

  it('is idempotent: a second pass finds nothing', async () => {
    await oldBackup('learnish-2026-11-03.db');
    expect(await scrub()).toHaveLength(1);
    expect(await scrub()).toEqual([]);
  });

  it('handles several backups, skips files that are not databases and ignores other files', async () => {
    const a = await oldBackup('learnish-2026-11-03.db');
    const b = await currentBackup('learnish-2026-11-04.db', 'plain', KEY);
    writeFileSync(join(dir, 'learnish-2026-11-02.db'), 'this is not a database');
    writeFileSync(join(dir, 'notes.txt'), KEY);
    const errors = [];
    const result = await scrub({ onError: (file, error) => errors.push([file, error.message]) });
    expect(result.sort()).toEqual([a, b].sort());
    expect(errors).toHaveLength(1);
    expect(errors[0][0]).toBe(join(dir, 'learnish-2026-11-02.db'));
    expect(readFileSync(join(dir, 'notes.txt'), 'utf8')).toBe(KEY);
  });

  it('reports a sidecar that cannot be removed instead of throwing', async () => {
    const file = await oldBackup('learnish-2026-11-03.db');
    const errors = [];
    // After the scrub switched the file out of WAL, put a non-empty folder where the -shm file would be: rmSync without
    // recursive throws on it, the way a file locked by another process does on Windows.
    const openThenBlock = async (options) => {
      const db = await open(options);
      const exec = db.exec.bind(db);
      db.exec = (sql) => {
        const result = exec(sql);
        if (/journal_mode/i.test(sql)) {
          mkdirSync(`${file}-shm`, { recursive: true });
          writeFileSync(join(`${file}-shm`, 'locked'), 'x');
        }
        return result;
      };
      return db;
    };
    const result = await scrub({ openDatabase: openThenBlock, onError: (target, error) => errors.push([target, error]) });
    expect(result).toEqual([file]);
    expect(containsKey(file)).toBe(false);
    expect(errors).toHaveLength(1);
    expect(errors[0][0]).toBe(`${file}-shm`);
    expect(errors[0][1]).toBeInstanceOf(Error);
  });

  it('does nothing when the folder does not exist', async () => {
    expect(await scrubBackupSecrets({ dir: join(root, 'missing'), openDatabase: open })).toEqual([]);
  });
});
