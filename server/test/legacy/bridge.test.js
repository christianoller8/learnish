import { request } from 'node:http';
import { createServer } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { BRIDGE_PAGE_PATH, BRIDGE_SCRIPT_PATH, startLegacyBridge } from '../../src/legacy-bridge/index.js';
import { makeEnv } from '../services/helpers.js';
import { safePort } from '../safe-port.js';

const open = [];
afterEach(async () => {
  while (open.length) await open.pop()();
});

async function start(extra = {}) {
  const env = makeEnv();
  const bridge = await startLegacyBridge({
    services: env.services,
    adapters: env.adapters,
    config: { dev: false, port: 5317 },
    port: await safePort(), // not 0: the OS may hand out a port that fetch refuses ("bad port")
    hosts: ['127.0.0.1'],
    clock: env.clock,
    ...extra,
  });
  if (bridge) open.push(() => bridge.close());
  return { env, bridge };
}

/** GET with an explicit Host header (fetch does not allow overriding it). */
export const getWithHost = (port, path, host) => new Promise((resolve, reject) => {
  const req = request({ host: '127.0.0.1', port, path, headers: { host } }, (res) => {
    res.resume();
    res.on('end', () => resolve(res.statusCode));
  });
  req.on('error', reject);
  req.end();
});

const base = (bridge) => `http://127.0.0.1:${bridge.port}`;
const post = (bridge, body, headers = {}) => fetch(`${base(bridge)}${BRIDGE_PAGE_PATH}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-learnish-client': '1', ...headers },
  body: JSON.stringify(body),
});

describe('legacy bridge: when it runs', () => {
  it('starts for a first run outside development', async () => {
    const { bridge } = await start();
    expect(bridge.port).toBeGreaterThan(0);
    expect(bridge.url).toBe(`http://localhost:${bridge.port}/legacy-import`);
  });

  it('does not start in development mode', async () => {
    expect((await start({ config: { dev: true, port: 5317 } })).bridge).toBeNull();
  });

  it('does not start once something was imported or the bridge already finished', async () => {
    const imported = makeEnv();
    imported.services.migration.importLegacy({ sourceKey: 'b2prep_state_v2', state: {} });
    expect(await startLegacyBridge({ services: imported.services, adapters: imported.adapters, config: { dev: false, port: 1 }, port: 0, hosts: ['127.0.0.1'] })).toBeNull();
    const finished = makeEnv();
    finished.adapters.kv.set('legacy_bridge_done_at', '1');
    expect(await startLegacyBridge({ services: finished.services, adapters: finished.adapters, config: { dev: false, port: 1 }, port: 0, hosts: ['127.0.0.1'] })).toBeNull();
  });

  it('does not start when the port is taken', async () => {
    const blocker = createServer();
    await new Promise((resolve) => blocker.listen(0, '127.0.0.1', resolve));
    open.push(() => new Promise((resolve) => blocker.close(resolve)));
    const { bridge } = await start({ port: blocker.address().port });
    expect(bridge).toBeNull();
  });
});

describe('legacy bridge: pages', () => {
  it('serves the page and the script with the security headers', async () => {
    const { bridge } = await start();
    const page = await fetch(`${base(bridge)}${BRIDGE_PAGE_PATH}`);
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain(`src="${BRIDGE_SCRIPT_PATH}"`);
    expect(html).toContain('data-target="http://127.0.0.1:5317/#/welcome"');
    expect(html).not.toMatch(/<script>[^<]/);
    expect(page.headers.get('content-security-policy')).toContain("script-src 'self'");
    const script = await fetch(`${base(bridge)}${BRIDGE_SCRIPT_PATH}`);
    const code = await script.text();
    expect(script.headers.get('content-type')).toContain('text/javascript');
    expect(code).toContain("localStorage.getItem('b2prep_state_v2')");
    expect(code).toContain('try {');
    expect(code).toContain('location.replace');
    expect(page.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('answers 404 elsewhere', async () => {
    const { bridge } = await start();
    expect((await fetch(`${base(bridge)}/api/health`)).status).toBe(404);
  });
});

describe('legacy bridge: import', () => {
  it('imports the state, records that it finished and closes', async () => {
    const { bridge, env } = await start();
    const response = await post(bridge, { sourceKey: 'b2prep_state_v2', state: { examDate: '2027-02-10', streak: 2, lastStudyDate: '2026-11-04' } });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'imported' });
    expect(env.adapters.profile.get().examDate).toBe('2027-02-10');
    expect(env.adapters.kv.get('legacy_bridge_done_at')).toBe(String(env.clock.now()));
    await bridge.closed;
    await expect(fetch(`${base(bridge)}${BRIDGE_PAGE_PATH}`)).rejects.toThrow();
  });

  it('accepts a null state (nothing in localStorage)', async () => {
    const { bridge } = await start();
    const response = await post(bridge, { sourceKey: 'b2prep_state_v2', state: null });
    expect((await response.json()).status).toBe('nothing_to_import');
  });

  it.each([
    ['no app header', { 'x-learnish-client': '' }],
    ['a foreign Origin', { origin: 'https://evil.example.com' }],
    ['a cross-site request', { 'sec-fetch-site': 'cross-site' }],
  ])('rejects %s', async (_label, headers) => {
    const { bridge, env } = await start();
    const response = await post(bridge, { sourceKey: 'b2prep_state_v2', state: { streak: 3, lastStudyDate: '2026-11-04' } }, headers);
    expect(response.status).toBe(403);
    expect(env.services.migration.status().status).toBe('pending');
  });

  it('rejects a foreign Host', async () => {
    const { bridge } = await start();
    expect(await getWithHost(bridge.port, BRIDGE_PAGE_PATH, 'evil.example.com')).toBe(403);
    expect(await getWithHost(bridge.port, BRIDGE_PAGE_PATH, `localhost:${bridge.port}`)).toBe(200);
  });

  it('rejects other content types, bad JSON and a wrong source key', async () => {
    const { bridge } = await start();
    const url = `${base(bridge)}${BRIDGE_PAGE_PATH}`;
    const headers = { 'x-learnish-client': '1' };
    expect((await fetch(url, { method: 'POST', headers: { ...headers, 'content-type': 'text/plain' }, body: '{}' })).status).toBe(415);
    expect((await fetch(url, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: '{nope' })).status).toBe(400);
    expect((await post(bridge, { sourceKey: 'other', state: {} })).status).toBe(400);
    expect((await post(bridge, 'text')).status).toBe(400);
  });

  it('refuses huge bodies', async () => {
    const { bridge } = await start();
    const response = await post(bridge, { sourceKey: 'b2prep_state_v2', state: { writingText: 'x'.repeat(1024 * 1024 + 10) } });
    expect(response.status).toBe(413);
  });

  it('closes by itself after the time limit', async () => {
    const { bridge } = await start({ timeoutMs: 20 });
    await bridge.closed;
    await expect(fetch(`${base(bridge)}${BRIDGE_PAGE_PATH}`)).rejects.toThrow();
  });
});
