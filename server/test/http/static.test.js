import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parseRange } from '../../src/services/speaking.js';
import { makeApp } from './helpers.js';

const dist = mkdtempSync(join(tmpdir(), 'learnish-dist-'));
mkdirSync(join(dist, 'assets'));
writeFileSync(join(dist, 'index.html'), '<!doctype html><title>LEARNISH app</title>');
writeFileSync(join(dist, 'assets', 'app.abc123.js'), 'console.log(1)');
writeFileSync(join(dist, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
writeFileSync(join(dist, 'manifest.webmanifest'), JSON.stringify({ name: 'Learnish' }));
afterAll(() => rmSync(dist, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));

describe('static client', () => {
  it('serves the web app manifest with its own media type and without cache (R1)', async () => {
    const { get } = await makeApp({ config: { clientDist: dist } });
    const response = await get('/manifest.webmanifest');
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toMatch(/^application\/manifest\+json/);
    expect(response.headers['cache-control']).toBe('no-cache');
    expect(response.json()).toEqual({ name: 'Learnish' });
  });

  it('serves index.html without cache', async () => {
    const { get } = await makeApp({ config: { clientDist: dist } });
    const response = await get('/');
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('LEARNISH app');
    expect(response.headers['cache-control']).toBe('no-cache');
    expect(response.headers['content-security-policy']).toContain("default-src 'self'");
  });

  it('serves hashed assets as immutable', async () => {
    const { get } = await makeApp({ config: { clientDist: dist } });
    const asset = await get('/assets/app.abc123.js');
    expect(asset.statusCode).toBe(200);
    expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect((await get('/favicon.svg')).headers['cache-control']).toBe('no-cache');
  });

  it('falls back to index.html for unknown routes but not for the API', async () => {
    const { get } = await makeApp({ config: { clientDist: dist } });
    const route = await get('/some/weird/url');
    expect(route.statusCode).toBe(200);
    expect(route.body).toContain('LEARNISH app');
    const api = await get('/api/missing');
    expect(api.statusCode).toBe(404);
    expect(api.json().error.code).toBe('NOT_FOUND');
  });

  it('does not leak files outside the build folder', async () => {
    const { get } = await makeApp({ config: { clientDist: dist } });
    for (const url of ['/../package.json', '/%2e%2e/package.json', '/assets/../../package.json', '/..%2f..%2fpackage.json']) {
      const response = await get(url);
      expect(response.body, url).not.toContain('"workspaces"');
    }
  });

  it('applies the Host rule to static files', async () => {
    const { get } = await makeApp({ config: { clientDist: dist } });
    expect((await get('/', { headers: { host: 'evil.example.com' } })).statusCode).toBe(403);
    expect((await get('/assets/app.abc123.js', { headers: { host: '192.168.0.4:5317' } })).statusCode).toBe(403);
  });

  it('explains how to build the client when it is missing', async () => {
    const { get } = await makeApp({ config: { clientDist: join(dist, 'nope') } });
    const response = await get('/');
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('text/html');
    expect(response.body).toContain('Falta compilar el cliente');
    expect(response.body).toContain('npm run build');
    expect((await get('/other')).statusCode).toBe(404);
  });

  it('answers HEAD requests', async () => {
    const { call } = await makeApp({ config: { clientDist: dist } });
    expect((await call('HEAD', '/')).statusCode).toBe(200);
  });
});

describe('parseRange', () => {
  it('parses closed, open and suffix ranges', () => {
    expect(parseRange('bytes=0-3', 10)).toEqual({ start: 0, end: 3 });
    expect(parseRange('bytes=4-', 10)).toEqual({ start: 4, end: 9 });
    expect(parseRange('bytes=-3', 10)).toEqual({ start: 7, end: 9 });
    expect(parseRange('bytes=-30', 10)).toEqual({ start: 0, end: 9 });
    expect(parseRange('bytes=5-99', 10)).toEqual({ start: 5, end: 9 });
  });

  it('refuses ranges that cannot be satisfied', () => {
    expect(parseRange('bytes=10-12', 10)).toBeNull();
    expect(parseRange('bytes=6-2', 10)).toBeNull();
    expect(parseRange('bytes=-0', 10)).toBeNull();
  });

  it('ignores headers that are not a single byte range', () => {
    expect(parseRange('bytes=0-1,4-5', 10)).toBeUndefined();
    expect(parseRange('items=0-1', 10)).toBeUndefined();
    expect(parseRange('bytes=-', 10)).toBeUndefined();
    expect(parseRange('garbage', 10)).toBeUndefined();
  });
});
