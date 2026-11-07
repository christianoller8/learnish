import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadContent } from '../../src/adapters/content/index.js';
import { openWithConstructor } from '../../src/adapters/sqlite/driver.js';
import { createSqliteAdapters } from '../../src/adapters/sqlite/index.js';
import { migrate } from '../../src/adapters/sqlite/migrate.js';
import { FIXTURE_CONTENT_DIR, fixtureBundle } from '../contracts/support.js';
import { availableDrivers } from './drivers.js';
import { createTestClock } from './harness.js';

// Validating the fixtures compiles every JSON Schema the first time: allow for a cold, busy machine.
vi.setConfig({ testTimeout: 30_000 });
fixtureBundle();

const drivers = await availableDrivers();
const constructors = {
  'node:sqlite': async () => (await import('node:sqlite')).DatabaseSync,
  'better-sqlite3': async () => (await import('better-sqlite3')).default,
};

describe.each(drivers)('loadContent (%s)', (driverName) => {
  let Ctor;
  let root;
  let contentDir;
  let db;
  let adapters;
  let clock;
  let logger;

  beforeEach(async () => {
    Ctor ??= await constructors[driverName]();
    root = mkdtempSync(join(tmpdir(), 'learnish-content-'));
    contentDir = join(root, 'content');
    cpSync(FIXTURE_CONTENT_DIR, contentDir, { recursive: true });
    db = openWithConstructor({ driverName, Ctor, filename: ':memory:' });
    migrate(db);
    clock = createTestClock();
    adapters = createSqliteAdapters(db, { clock });
    logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  });
  afterEach(() => {
    db.close();
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });

  const load = () => loadContent({ contentDir, adapters, clock, logger });
  const edit = (relative, change) => {
    const path = join(contentDir, relative);
    writeFileSync(path, change(readFileSync(path, 'utf8')));
  };

  it('validates, projects and stores the content on first load', () => {
    const report = load();
    expect(report).toMatchObject({ ok: true, reloaded: true, errorCount: 0 });
    expect(report.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(report.counts.tasks).toBeGreaterThan(20);
    expect(adapters.content.getMeta()).toEqual({ hash: report.hash, loadedAt: clock.now(), counts: report.counts });
    expect(adapters.content.getTask('rue-p1-001')).not.toBeNull();
    expect(adapters.content.search('condicionales', { limit: 5 }).length).toBeGreaterThan(0);
  });

  it('does not touch the database when nothing changed', () => {
    const first = load();
    clock.advance(60_000);
    const spy = vi.spyOn(adapters.content, 'replaceAll');
    const second = load();
    expect(second).toMatchObject({ ok: true, reloaded: false, hash: first.hash });
    expect(spy).not.toHaveBeenCalled();
    expect(adapters.content.getMeta().loadedAt).toBe(first.loadedAt);
  });

  it('reloads when a file changes', () => {
    const first = load();
    clock.advance(60_000);
    edit('tasks/rue/rue-p1-001.json', (text) => text.replace('"title": "', '"title": "Revised '));
    const second = load();
    expect(second.reloaded).toBe(true);
    expect(second.hash).not.toBe(first.hash);
    expect(adapters.content.getTask('rue-p1-001').title).toMatch(/^Revised /);
    expect(adapters.content.getMeta().loadedAt).toBe(clock.now());
  });

  it('gives the same hash when line endings change (canonical JSON)', () => {
    const first = load();
    edit('tasks/rue/rue-p1-001.json', (text) => text.replace(/\r?\n/g, '\r\n'));
    edit('theory/grammar-conditionals.json', (text) => `\uFEFF${text}`);
    const second = load();
    expect(second).toMatchObject({ reloaded: false, hash: first.hash });
  });

  it('discards a file that is not valid JSON and reports it, loading the rest', () => {
    writeFileSync(join(contentDir, 'tasks', 'rue', 'rue-p1-002.json'), '{ not json');
    const report = load();
    expect(report.ok).toBe(false);
    expect(report.errorCount).toBeGreaterThanOrEqual(1);
    expect(report.errors[0]).toMatchObject({ file: 'tasks/rue/rue-p1-002.json', code: 'json-parse' });
    expect(adapters.content.getTask('rue-p1-001')).not.toBeNull();
    expect(adapters.content.getTask('rue-p1-002')).toBeNull();
    expect(logger.error).toHaveBeenCalled();
  });

  it('discards a schema-invalid file and the exam that depends on it', () => {
    edit('tasks/rue/mock1-rue-p1.json', (text) => text.replace('"type": "rue.p1"', '"type": "rue.p9"'));
    const report = load();
    expect(report.ok).toBe(false);
    expect(adapters.content.getTask('mock1-rue-p1')).toBeNull();
    expect(adapters.content.getExam('mock-1')).toBeNull();
    expect(adapters.content.getTask('rue-p1-001')).not.toBeNull();
  });

  it('does not reload because of an invalid file, and loads it once it is fixed', () => {
    const first = load();
    const brokenPath = join(contentDir, 'tasks', 'rue', 'rue-p1-099.json');
    writeFileSync(brokenPath, '{ nope');
    const second = load();
    expect(second).toMatchObject({ ok: false, reloaded: false, hash: first.hash });
    writeFileSync(brokenPath, readFileSync(join(contentDir, 'tasks', 'rue', 'rue-p1-001.json'), 'utf8').replace('"rue-p1-001"', '"rue-p1-099"'));
    const third = load();
    expect(third).toMatchObject({ ok: true, reloaded: true });
    expect(adapters.content.getTask('rue-p1-099')).not.toBeNull();
  });

  it('keeps the previous content and reports an error when the folder is missing', () => {
    load();
    rmSync(contentDir, { recursive: true });
    const report = load();
    expect(report).toMatchObject({ ok: false, reloaded: false });
    expect(report.errors[0].code).toBe('content-dir-missing');
    expect(adapters.content.getTask('rue-p1-001')).not.toBeNull();
  });

  it('tolerates a review ledger at the root', () => {
    writeFileSync(join(contentDir, 'review-ledger.json'), '{}');
    expect(load()).toMatchObject({ ok: true, reloaded: true });
  });

  it('logs a summary line through the logger', () => {
    load();
    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining('content'));
  });

  it('works without a logger', () => {
    expect(() => loadContent({ contentDir, adapters, clock })).not.toThrow();
  });
});
