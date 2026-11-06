import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../../src/adapters/sqlite/driver.js';
import { hasPendingMigrations, latestMigrationVersion, migrate, schemaVersion } from '../../src/adapters/sqlite/migrate.js';
import { availableDrivers } from './drivers.js';

const drivers = await availableDrivers();
const opened = [];
const dirs = [];
const open = async (driver) => {
  const db = await openDatabase({ filename: ':memory:', driver });
  opened.push(db);
  return db;
};
const tempMigrations = (files) => {
  const dir = mkdtempSync(join(tmpdir(), 'learnish-mig-'));
  dirs.push(dir);
  for (const [name, sql] of Object.entries(files)) writeFileSync(join(dir, name), sql);
  return dir;
};
afterEach(() => {
  while (opened.length) opened.pop().close();
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

const TABLES = [
  'app_kv', 'profile', 'app_secret', 'content_meta', 'content_task', 'content_question', 'content_theory',
  'content_deck', 'content_vocab_card', 'content_exam', 'content_search', 'practice_session', 'question_attempt',
  'user_accepted_answer', 'content_flag', 'theory_progress', 'study_day', 'xp_event', 'badge_unlock', 'srs_card',
  'srs_review', 'daily_plan', 'exam_session', 'exam_answer', 'exam_paper_result', 'writing_submission',
  'ai_request', 'speaking_recording', 'speaking_assessment', 'legacy_import',
];

describe.each(drivers)('migrate (%s)', (driver) => {
  it('creates the whole schema from an empty database', async () => {
    const db = await open(driver);
    const result = migrate(db);
    expect(result).toEqual({ from: 0, to: latestMigrationVersion(), applied: ['001_initial.sql'] });
    expect(schemaVersion(db)).toBe(latestMigrationVersion());
    const names = db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table') AND name NOT LIKE 'sqlite_%'").all().map((r) => r.name);
    for (const table of TABLES) expect(names).toContain(table);
  });

  it('does nothing on the second run', async () => {
    const db = await open(driver);
    migrate(db);
    const again = migrate(db);
    expect(again).toEqual({ from: 1, to: 1, applied: [] });
    expect(hasPendingMigrations(db)).toBe(false);
  });

  it('reports pending migrations on a fresh database', async () => {
    const db = await open(driver);
    expect(hasPendingMigrations(db)).toBe(true);
  });

  it('applies only the missing migrations, in order', async () => {
    const dir = tempMigrations({
      '001_a.sql': 'CREATE TABLE a (id INTEGER);',
      '002_b.sql': 'CREATE TABLE b (id INTEGER);',
      '003_c.sql': 'CREATE TABLE c (id INTEGER);',
    });
    const db = await open(driver);
    db.exec('CREATE TABLE a (id INTEGER); PRAGMA user_version = 1');
    expect(migrate(db, { dir })).toEqual({ from: 1, to: 3, applied: ['002_b.sql', '003_c.sql'] });
  });

  it('rolls back a failing migration and reports it', async () => {
    const dir = tempMigrations({
      '001_a.sql': 'CREATE TABLE a (id INTEGER);',
      '002_bad.sql': 'CREATE TABLE b (id INTEGER); INSERT INTO nowhere VALUES (1);',
    });
    const db = await open(driver);
    expect(() => migrate(db, { dir })).toThrow(/002_bad\.sql/);
    expect(schemaVersion(db)).toBe(1);
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name);
    expect(tables).toContain('a');
    expect(tables).not.toContain('b');
  });

  it('rejects a gap in the migration numbers', async () => {
    const dir = tempMigrations({ '001_a.sql': 'SELECT 1;', '003_c.sql': 'SELECT 1;' });
    const db = await open(driver);
    expect(() => migrate(db, { dir })).toThrow(/gap|contiguous/i);
  });

  it('refuses a database newer than the code', async () => {
    const db = await open(driver);
    db.exec('PRAGMA user_version = 99');
    expect(() => migrate(db)).toThrow(/newer/);
  });

  it('enforces the table constraints of the initial schema', async () => {
    const db = await open(driver);
    migrate(db);
    expect(() => db.prepare("INSERT INTO profile (id, daily_goal_xp, created_at, updated_at) VALUES (1, 55, 0, 0)").run()).toThrow();
    expect(() => db.prepare("INSERT INTO profile (id, daily_goal_xp, created_at, updated_at) VALUES (2, 50, 0, 0)").run()).toThrow();
    db.prepare("INSERT INTO profile (id, created_at, updated_at) VALUES (1, 0, 0)").run();
  });
});

describe('schema parity between drivers', () => {
  it('produces an identical schema with both drivers', async () => {
    if (drivers.length < 2) return;
    const dumps = [];
    for (const driver of drivers) {
      const db = await open(driver);
      migrate(db);
      dumps.push(db.prepare("SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name").all());
    }
    expect(dumps[1]).toEqual(dumps[0]);
  });
});
