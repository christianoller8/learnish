import { request } from 'node:http';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../src/http/app.js';
import { FIXTURES_DIR } from '../content/helpers.js';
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
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe('the application over a real socket', () => {
  it('listens on 127.0.0.1 and answers /api/health', async () => {
    const env = makeEnv();
    const config = { port: 0, dev: false };
    const app = await buildApp({ services: env.services, config });
    await app.listen({ host: '127.0.0.1', port: 0 });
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
  const options = (name) => ({ port: 0, dataDir: join(tmp, name), contentDir: FIXTURES_DIR, clientDist: join(tmp, 'no-dist'), bridge: false });

  it('opens the database, loads the content, serves the API and closes cleanly', async () => {
    const server = await startServer(options('first'));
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
    const first = await startServer(options('again'));
    await fetch(`${first.url}/api/practice/sessions`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-learnish-client': '1' }, body: JSON.stringify({ taskId: 'rue-p2-001', mode: 'practice' }) });
    expect(first.report.reloaded).toBe(true);
    await first.close();
    const second = await startServer(options('again'));
    try {
      expect(second.report.reloaded).toBe(false);
      const album = await (await fetch(`${second.url}/api/album`)).json();
      expect(album.total).toBe(19);
    } finally {
      await second.close();
    }
  });

  it('turns AI feedback left pending by a stopped server into an error on startup', async () => {
    const first = await startServer(options('pending-ai'));
    const { writing } = first.adapters;
    const draft = writing.create({ taskId: 'writing-p1-001', genre: 'essay', examSessionId: null, status: 'draft', text: 'some words', createdAt: Date.now() });
    writing.update(draft.id, { status: 'submitted', submittedAt: 1, submittedDay: '2026-11-05', aiStatus: 'pending' });
    const requestId = writing.insertAiRequest({ submissionId: draft.id, requestedAt: Date.now(), dayKey: '2026-11-05', model: 'pending', status: 'pending' });
    await first.close();
    const second = await startServer(options('pending-ai'));
    try {
      expect(second.adapters.writing.get(draft.id)).toMatchObject({ aiStatus: 'error', aiErrorCode: 'AI_UNAVAILABLE' });
      expect(requestId).toBeGreaterThan(0);
    } finally {
      await second.close();
    }
  });

  it('starts even when the content folder is missing and reports it in /api/health', async () => {
    const server = await startServer({ ...options('nocontent'), contentDir: join(tmp, 'missing-content') });
    try {
      const health = await (await fetch(`${server.url}/api/health`)).json();
      expect(health.content).toMatchObject({ ok: false, errorCount: 1 });
    } finally {
      await server.close();
    }
  });

  it('only accepts its own host after listening on port 0', async () => {
    const server = await startServer(options('host'));
    try {
      expect(await getWithHost(server.port, '/api/health', 'localhost:80')).toBe(403);
      expect(await getWithHost(server.port, '/api/health', `localhost:${server.port}`)).toBe(200);
    } finally {
      await server.close();
    }
  });
});
