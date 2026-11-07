import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../../src/adapters/sqlite/driver.js';
import { availableDrivers } from './drivers.js';

const drivers = await availableDrivers();
const opened = [];
const dirs = [];
const open = async (driver, filename = ':memory:') => {
  const db = await openDatabase({ filename, driver });
  opened.push(db);
  return db;
};
afterEach(() => {
  while (opened.length) opened.pop().close();
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

describe.each(drivers)('sqlite driver (%s)', (driver) => {
  it('reports its driver name', async () => {
    expect((await open(driver)).driverName).toBe(driver);
  });

  it('applies the PRAGMAs on open', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'learnish-driver-'));
    dirs.push(dir);
    const db = await open(driver, join(dir, 'x.db'));
    expect(db.prepare('PRAGMA journal_mode').get().journal_mode).toBe('wal');
    expect(db.prepare('PRAGMA foreign_keys').get().foreign_keys).toBe(1);
    expect(db.prepare('PRAGMA busy_timeout').get().timeout).toBe(5000);
    expect(db.prepare('PRAGMA synchronous').get().synchronous).toBe(1);
  });

  it('overwrites deleted content with zeros (secure_delete) so a removed secret does not linger', async () => {
    expect((await open(driver)).prepare('PRAGMA secure_delete').get().secure_delete).toBe(1);
  });

  it('runs, gets and alls with named parameters', async () => {
    const db = await open(driver);
    db.exec('CREATE TABLE t (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, flag INTEGER, note TEXT)');
    const ins = db.prepare('INSERT INTO t (name, flag, note) VALUES (@name, @flag, @note)');
    const first = ins.run({ name: 'a', flag: true, note: undefined });
    expect(first).toEqual({ changes: 1, lastInsertRowid: 1 });
    ins.run({ name: 'b', flag: false, note: 'x' });
    expect(db.prepare('SELECT * FROM t WHERE id = @id').get({ id: 1 })).toEqual({ id: 1, name: 'a', flag: 1, note: null });
    expect(db.prepare('SELECT name FROM t ORDER BY id').all()).toEqual([{ name: 'a' }, { name: 'b' }]);
    expect(db.prepare('SELECT * FROM t WHERE id = @id').get({ id: 99 })).toBeUndefined();
  });

  it('returns plain objects and numeric ids', async () => {
    const db = await open(driver);
    db.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)');
    const result = db.prepare('INSERT INTO t (v) VALUES (@v)').run({ v: 'z' });
    expect(typeof result.lastInsertRowid).toBe('number');
    const row = db.prepare('SELECT * FROM t').get();
    expect(Object.getPrototypeOf(row)).toBe(Object.prototype);
  });

  it('commits a transaction and returns its value', async () => {
    const db = await open(driver);
    db.exec('CREATE TABLE t (v INTEGER)');
    const value = db.transaction(() => {
      db.prepare('INSERT INTO t VALUES (@v)').run({ v: 1 });
      return 'done';
    });
    expect(value).toBe('done');
    expect(db.prepare('SELECT COUNT(*) AS n FROM t').get().n).toBe(1);
  });

  it('rolls back and rethrows when the transaction throws', async () => {
    const db = await open(driver);
    db.exec('CREATE TABLE t (v INTEGER)');
    expect(() =>
      db.transaction(() => {
        db.prepare('INSERT INTO t VALUES (@v)').run({ v: 1 });
        throw new Error('boom');
      }),
    ).toThrow('boom');
    expect(db.prepare('SELECT COUNT(*) AS n FROM t').get().n).toBe(0);
  });

  it('nests transactions with savepoints', async () => {
    const db = await open(driver);
    db.exec('CREATE TABLE t (v INTEGER)');
    const insert = (v) => db.prepare('INSERT INTO t VALUES (@v)').run({ v });
    db.transaction(() => {
      insert(1);
      expect(() =>
        db.transaction(() => {
          insert(2);
          throw new Error('inner');
        }),
      ).toThrow('inner');
      db.transaction(() => insert(3));
    });
    expect(db.prepare('SELECT v FROM t ORDER BY v').all()).toEqual([{ v: 1 }, { v: 3 }]);
  });

  it('rolls back the outer transaction when the outer fn throws after an inner commit', async () => {
    const db = await open(driver);
    db.exec('CREATE TABLE t (v INTEGER)');
    expect(() =>
      db.transaction(() => {
        db.transaction(() => db.prepare('INSERT INTO t VALUES (1)').run());
        throw new Error('outer');
      }),
    ).toThrow('outer');
    expect(db.prepare('SELECT COUNT(*) AS n FROM t').get().n).toBe(0);
    // The connection is usable afterwards.
    db.transaction(() => db.prepare('INSERT INTO t VALUES (2)').run());
    expect(db.prepare('SELECT COUNT(*) AS n FROM t').get().n).toBe(1);
  });

  it('refuses an async transaction function and rolls back', async () => {
    const db = await open(driver);
    db.exec('CREATE TABLE t (v INTEGER)');
    expect(() =>
      db.transaction(async () => {
        db.prepare('INSERT INTO t VALUES (1)').run();
      }),
    ).toThrow(/synchronous/);
    expect(db.prepare('SELECT COUNT(*) AS n FROM t').get().n).toBe(0);
  });

  it('enforces foreign keys', async () => {
    const db = await open(driver);
    db.exec('CREATE TABLE p (id INTEGER PRIMARY KEY); CREATE TABLE c (pid INTEGER REFERENCES p(id))');
    expect(() => db.prepare('INSERT INTO c VALUES (1)').run()).toThrow(/FOREIGN KEY/);
  });

  it('supports FTS5', async () => {
    const db = await open(driver);
    db.exec("CREATE VIRTUAL TABLE s USING fts5(title, tokenize = 'unicode61 remove_diacritics 2')");
    db.prepare('INSERT INTO s (title) VALUES (@t)').run({ t: 'Teoría' });
    expect(db.prepare('SELECT COUNT(*) AS n FROM s WHERE s MATCH @q').get({ q: 'teoria' }).n).toBe(1);
  });

  it('closes twice without error', async () => {
    const db = await open(driver);
    db.close();
    expect(() => db.close()).not.toThrow();
  });
});

describe('openDatabase driver selection', () => {
  it('rejects an unknown driver', async () => {
    await expect(openDatabase({ filename: ':memory:', driver: 'nope' })).rejects.toThrow(/Unknown SQLite driver/);
  });

  it('falls back to node:sqlite when better-sqlite3 cannot load (auto)', async () => {
    if (!drivers.includes('node:sqlite')) return;
    const db = await openDatabase({
      filename: ':memory:',
      driver: 'auto',
      loaders: { 'better-sqlite3': async () => { throw new Error('no binary'); } },
    });
    opened.push(db);
    expect(db.driverName).toBe('node:sqlite');
  });

  it('fails when a forced driver cannot load', async () => {
    await expect(
      openDatabase({ filename: ':memory:', driver: 'better-sqlite3', loaders: { 'better-sqlite3': async () => { throw new Error('no binary'); } } }),
    ).rejects.toThrow('no binary');
  });

  it('prefers better-sqlite3 in auto mode when it loads', async () => {
    if (!drivers.includes('better-sqlite3')) return;
    const db = await openDatabase({ filename: ':memory:', driver: 'auto' });
    opened.push(db);
    expect(db.driverName).toBe('better-sqlite3');
  });
});
