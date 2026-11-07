import { request } from 'node:http';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { migrate, openDatabase, plainCipher } from '../../src/adapters/sqlite/index.js';
import { buildApp } from '../../src/http/app.js';
import { FIXTURES_DIR } from '../content/helpers.js';
import { safePort } from '../safe-port.js';
import { makeEnv } from '../services/helpers.js';
import { startServer } from '../../src/main.js';

// These tests start a real server (database, migrations, content load); under CPU load they can take far
// longer than the global 30 s, as the content suites do.
vi.setConfig({ testTimeout: 60000 });

const getWithHost = (port, path, host) => new Promise((resolve, reject) => {
  const req = request({ host: '127.0.0.1', port, path, headers: { host } }, (res) => {
    res.resume();
    res.on('end', () => resolve(res.statusCode));
  });
  req.on('error', reject);
  req.end();
});

const tmp = mkdtempSync(join(tmpdir(), 'learnish-server-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));

describe('the application over a real socket', () => {
  it('listens on 127.0.0.1 and answers /api/health', async () => {
    const env = makeEnv();
    const config = { port: 0, dev: false };
    const app = await buildApp({ services: env.services, config });
    await app.listen({ host: '127.0.0.1', port: await safePort() });
    config.port = app.server.address().port;
    try {
      expect(app.server.address().address).toBe('127.0.0.1');
      const response = await fetch(`http://127.0.0.1:${config.port}/api/health`);
      expect(response.status).toBe(200);
      expect((await response.json()).app).toBe('learnish');
      expect(await getWithHost(config.port, '/api/health', 'evil.example.com')).toBe(403);
    } finally {
      await app.close();
    }
  });
});

describe('startServer', () => {
  const options = async (name) => ({ port: await safePort(), dataDir: join(tmp, name), contentDir: FIXTURES_DIR, clientDist: join(tmp, 'no-dist'), bridge: false, cipher: plainCipher });

  it('opens the database, loads the content, serves the API and closes cleanly', async () => {
    const server = await startServer(await options('first'));
    try {
      expect(server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
      const health = await (await fetch(`${server.url}/api/health`)).json();
      expect(health).toMatchObject({ status: 'ok', app: 'learnish', sqliteDriver: server.driver, content: { ok: true, errorCount: 0, counts: { tasks: 37, theory: 2, cards: 5, exams: 1 } } });
      expect(['better-sqlite3', 'node:sqlite']).toContain(health.sqliteDriver);

      const created = await fetch(`${server.url}/api/practice/sessions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-learnish-client': '1' },
        body: JSON.stringify({ taskId: 'rue-p2-001', mode: 'practice' }),
      });
      expect(created.status).toBe(201);
      expect(readdirSync(join(tmp, 'first'))).toEqual(expect.arrayContaining(['learnish.db', 'recordings', 'backups', 'logs']));
      expect(readdirSync(join(tmp, 'first', 'backups')).some((f) => /^learnish-\d{4}-\d{2}-\d{2}\.db$/.test(f))).toBe(true);
    } finally {
      await server.close();
    }
  });

  it('keeps the data between runs and does not reload unchanged content', async () => {
    const first = await startServer(await options('again'));
    await fetch(`${first.url}/api/practice/sessions`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-learnish-client': '1' }, body: JSON.stringify({ taskId: 'rue-p2-001', mode: 'practice' }) });
    expect(first.report.reloaded).toBe(true);
    await first.close();
    const second = await startServer(await options('again'));
    try {
      expect(second.report.reloaded).toBe(false);
      const album = await (await fetch(`${second.url}/api/album`)).json();
      expect(album.total).toBe(19);
    } finally {
      await second.close();
    }
  });

  it('turns AI feedback left pending by a stopped server into an error on startup', async () => {
    const first = await startServer(await options('pending-ai'));
    const { writing } = first.adapters;
    const draft = writing.create({ taskId: 'writing-p1-001', genre: 'essay', examSessionId: null, status: 'draft', text: 'some words', createdAt: Date.now() });
    writing.update(draft.id, { status: 'submitted', submittedAt: 1, submittedDay: '2026-11-05', aiStatus: 'pending' });
    const requestId = writing.insertAiRequest({ submissionId: draft.id, requestedAt: Date.now(), dayKey: '2026-11-05', model: 'pending', status: 'pending' });
    await first.close();
    const second = await startServer(await options('pending-ai'));
    try {
      expect(second.adapters.writing.get(draft.id)).toMatchObject({ aiStatus: 'error', aiErrorCode: 'AI_UNAVAILABLE' });
      expect(requestId).toBeGreaterThan(0);
    } finally {
      await second.close();
    }
  });

  it('backs up a v1 database before migrating it to v2 and keeps what it held', async () => {
    const dataDir = join(tmp, 'v1-upgrade');
    mkdirSync(dataDir, { recursive: true });
    const onlyV1 = join(tmp, 'v1-migrations');
    mkdirSync(onlyV1, { recursive: true });
    copyFileSync(fileURLToPath(new URL('../../src/adapters/sqlite/migrations/001_initial.sql', import.meta.url)), join(onlyV1, '001_initial.sql'));
    const db = await openDatabase({ filename: join(dataDir, 'learnish.db'), driver: 'auto' });
    migrate(db, { dir: onlyV1 });
    db.prepare("INSERT INTO profile (id, name, theme, created_at, updated_at) VALUES (1, 'Ana', 'dark', 1, 1)").run();
    db.prepare("INSERT INTO app_secret (name, value, updated_at) VALUES ('anthropic_api_key', 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz', 5)").run();
    db.close();

    const server = await startServer(await options('v1-upgrade'));
    try {
      expect(readdirSync(join(dataDir, 'backups')).some((f) => /^pre-migration-v1-\d{8}T\d{6}Z\.db$/.test(f))).toBe(true);
      expect(await (await fetch(`${server.url}/api/profile`)).json()).toMatchObject({ name: 'Ana', theme: 'dark', readingSize: 'm', targetScale: 160 });
      expect(await (await fetch(`${server.url}/api/settings/ai`)).json()).toMatchObject({ configured: true, maskedKey: 'sk-ant-…wxyz', keyStorage: 'plain', keyReadable: true });
      expect(server.adapters.content.getMeta().counts.tasks).toBe(37); // the projection was rebuilt after the migration emptied content_meta
    } finally {
      await server.close();
    }
  });

  it('reports the day of the daily backup and no simulated AI in /api/health', async () => {
    const server = await startServer(await options('health-v21'));
    try {
      const health = await (await fetch(`${server.url}/api/health`)).json();
      expect(health.aiFake).toBe(false);
      expect(health.lastBackupDay).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(health.version).toBe('2.1.0');
    } finally {
      await server.close();
    }
  });

  it('uses the simulated AI with aiFake: the key test needs no call to Anthropic', async () => {
    const warnings = [];
    const server = await startServer({ ...(await options('ai-fake')), aiFake: true, log: { info() {}, warn: (m) => warnings.push(m), error() {} } });
    try {
      expect(warnings).toContain('IA simulada (solo pruebas)');
      expect((await (await fetch(`${server.url}/api/health`)).json()).aiFake).toBe(true);
      const send = (method, path, body) => fetch(`${server.url}${path}`, { method, headers: { 'content-type': 'application/json', 'x-learnish-client': '1' }, body: JSON.stringify(body) });
      expect((await send('PUT', '/api/settings/ai/key', { apiKey: 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz' })).status).toBe(200);
      // A real client would call Anthropic with this made-up key and fail; the simulated one accepts it.
      const tested = await send('POST', '/api/settings/ai/test');
      expect(await tested.json()).toEqual({ ok: true });
    } finally {
      await server.close();
    }
  });

  it('starts even when the content folder is missing and reports it in /api/health', async () => {
    const server = await startServer({ ...(await options('nocontent')), contentDir: join(tmp, 'missing-content') });
    try {
      const health = await (await fetch(`${server.url}/api/health`)).json();
      expect(health.content).toMatchObject({ ok: false, errorCount: 1 });
    } finally {
      await server.close();
    }
  });

  it('only accepts its own host after listening on port 0', async () => {
    const server = await startServer(await options('host'));
    try {
      expect(await getWithHost(server.port, '/api/health', 'localhost:80')).toBe(403);
      expect(await getWithHost(server.port, '/api/health', `localhost:${server.port}`)).toBe(200);
    } finally {
      await server.close();
    }
  });
});
