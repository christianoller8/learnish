import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../../src/adapters/sqlite/driver.js';
import { hasPendingMigrations, latestMigrationVersion, migrate, schemaVersion } from '../../src/adapters/sqlite/migrate.js';
import { availableDrivers } from './drivers.js';

const MIGRATIONS_DIR = fileURLToPath(new URL('../../src/adapters/sqlite/migrations/', import.meta.url));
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
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

const TABLES = [
  'app_kv', 'profile', 'app_secret', 'content_meta', 'content_task', 'content_question', 'content_theory',
  'content_deck', 'content_vocab_card', 'content_exam', 'content_search', 'practice_session', 'question_attempt',
  'user_accepted_answer', 'content_flag', 'theory_progress', 'study_day', 'xp_event', 'badge_unlock', 'srs_card',
  'srs_review', 'daily_plan', 'exam_session', 'exam_answer', 'exam_paper_result', 'writing_submission',
  'ai_request', 'speaking_recording', 'speaking_assessment', 'legacy_import',
  'streak_freeze', 'weekly_challenge', 'ai_call', 'ai_explanation', 'generated_task', 'generated_question', 'speaking_ai_feedback',
];

describe.each(drivers)('migrate (%s)', (driver) => {
  it('creates the whole schema from an empty database', async () => {
    const db = await open(driver);
    const result = migrate(db);
    expect(result).toEqual({ from: 0, to: latestMigrationVersion(), applied: ['001_initial.sql', '002_v21.sql'] });
    expect(schemaVersion(db)).toBe(latestMigrationVersion());
    const names = db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table') AND name NOT LIKE 'sqlite_%'").all().map((r) => r.name);
    for (const table of TABLES) expect(names).toContain(table);
  });

  it('does nothing on the second run', async () => {
    const db = await open(driver);
    migrate(db);
    const again = migrate(db);
    expect(again).toEqual({ from: 2, to: 2, applied: [] });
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

describe.each(drivers)('migration 002 (%s)', (driver) => {
  /** A database at version 1 holding user data, built by running only 001. */
  async function v1Database() {
    const dir = tempMigrations({ '001_initial.sql': readFileSync(join(MIGRATIONS_DIR, '001_initial.sql'), 'utf8') });
    const db = await open(driver);
    migrate(db, { dir });
    db.prepare("INSERT INTO profile (id, name, theme, created_at, updated_at) VALUES (1, 'Ana', 'dark', 10, 10)").run();
    db.prepare("INSERT INTO app_secret (name, value, updated_at) VALUES ('anthropic_api_key', 'sk-ant-test-abcd1234', 5)").run();
    db.prepare("INSERT INTO content_meta (id, hash, loaded_at, counts_json) VALUES (1, 'h', 1, '{}')").run();
    db.prepare("INSERT INTO speaking_recording (task_id, part, file_name, mime_type, duration_ms, size_bytes, created_at) VALUES ('t', 1, '1.webm', 'audio/webm', 1000, 10, 3)").run();
    return db;
  }

  it('upgrades a populated v1 database keeping its data', async () => {
    const db = await v1Database();
    expect(schemaVersion(db)).toBe(1);
    expect(migrate(db)).toEqual({ from: 1, to: 2, applied: ['002_v21.sql'] });
    const profile = db.prepare('SELECT * FROM profile').get();
    expect(profile).toMatchObject({ name: 'Ana', theme: 'dark', reading_size: 'm', contrast: 'system', sounds: 0, reminder_enabled: 0, reminder_time: '19:00', target_scale: 160 });
    expect(profile.speech_consent_at).toBeNull();
    expect(profile.tour_done_at).toBeNull();
    expect(profile.weekly_seen_week).toBeNull();
    expect(db.prepare('SELECT value, cipher, last4 FROM app_secret').get()).toEqual({ value: 'sk-ant-test-abcd1234', cipher: 'plain', last4: '1234' });
    expect(db.prepare('SELECT COUNT(*) AS n FROM content_meta').get().n).toBe(0);
    expect(db.prepare('SELECT transcript, transcript_json FROM speaking_recording').get()).toEqual({ transcript: null, transcript_json: null });
  });

  it('enforces the new column constraints', async () => {
    const db = await open(driver);
    migrate(db);
    db.prepare('INSERT INTO profile (id, created_at, updated_at) VALUES (1, 0, 0)').run();
    for (const [column, value] of [['reading_size', "'xxl'"], ['contrast', "'low'"], ['sounds', '2'], ['reminder_time', "'24:00'"], ['reminder_time', "'7:00'"], ['target_scale', '170']]) {
      expect(() => db.exec(`UPDATE profile SET ${column} = ${value}`), `${column}=${value}`).toThrow();
    }
    db.exec("UPDATE profile SET reading_size = 'xl', contrast = 'more', reminder_time = '23:59', target_scale = 180");
  });

  it('keeps a migrated database copyable with VACUUM INTO', async () => {
    const db = await v1Database();
    migrate(db);
    const dir = mkdtempSync(join(tmpdir(), 'learnish-vac-'));
    dirs.push(dir);
    const target = join(dir, 'copy.db');
    db.prepare('VACUUM INTO @target').run({ target });
    expect(existsSync(target)).toBe(true);
  });

  it('makes the fts5vocab view readable', async () => {
    const db = await open(driver);
    migrate(db);
    expect(db.prepare('SELECT COUNT(*) AS n FROM content_search_terms').get().n).toBe(0);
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
