import { describe, expect, it } from 'vitest';
import { SECURITY_HEADERS } from '../../src/http/security.js';
import { PORT, makeApp } from './helpers.js';

const code = (response) => response.json().error.code;

describe('defence 2: closed list of Host', () => {
  it('accepts 127.0.0.1 and localhost with the server port', async () => {
    const { get } = await makeApp();
    expect((await get('/api/health')).statusCode).toBe(200);
    expect((await get('/api/health', { headers: { host: `localhost:${PORT}` } })).statusCode).toBe(200);
  });

  it.each([
    ['a foreign domain', 'evil.example.com'],
    ['a foreign domain with the port (DNS rebinding)', `evil.example.com:${PORT}`],
    ['a local network IP', `192.168.1.20:${PORT}`],
    ['0.0.0.0', `0.0.0.0:${PORT}`],
    ['another port', '127.0.0.1:9999'],
    ['no port', '127.0.0.1'],
    ['the inject default', 'localhost:80'],
    ['an empty host', ''],
  ])('rejects %s with 403 FORBIDDEN_HOST', async (_label, host) => {
    const { get } = await makeApp();
    const response = await get('/api/health', { headers: { host } });
    expect(response.statusCode).toBe(403);
    expect(code(response)).toBe('FORBIDDEN_HOST');
  });

  it('rejects a missing Host header', async () => {
    const { get } = await makeApp();
    const response = await get('/api/health', { headers: { host: undefined } });
    expect(response.statusCode).toBe(403);
  });

  it('rejects a foreign host on static paths too', async () => {
    const { get } = await makeApp();
    const response = await get('/index.html', { headers: { host: 'evil.example.com' } });
    expect(response.statusCode).toBe(403);
    expect(code(response)).toBe('FORBIDDEN_HOST');
  });

  it('accepts the dev ports only in development mode', async () => {
    const prod = await makeApp();
    expect((await prod.get('/api/health', { headers: { host: 'localhost:5173' } })).statusCode).toBe(403);
    const dev = await makeApp({ dev: true });
    expect((await dev.get('/api/health', { headers: { host: 'localhost:5173' } })).statusCode).toBe(200);
    expect((await dev.get('/api/health', { headers: { host: '127.0.0.1:5173' } })).statusCode).toBe(200);
    expect((await dev.get('/api/health', { headers: { host: 'localhost:5174' } })).statusCode).toBe(403);
  });

  it('follows the port of the server when it changes (port 0 in tests)', async () => {
    const { get } = await makeApp({ config: { port: 6000 } });
    expect((await get('/api/health', { headers: { host: '127.0.0.1:6000' } })).statusCode).toBe(200);
    expect((await get('/api/health', { headers: { host: `127.0.0.1:${PORT}` } })).statusCode).toBe(403);
  });
});

describe('defence 3: Sec-Fetch-Site', () => {
  it.each(['cross-site', 'same-site'])('rejects %s on GET and POST', async (site) => {
    const { get, post } = await makeApp();
    const getResponse = await get('/api/health', { headers: { 'sec-fetch-site': site } });
    expect(getResponse.statusCode).toBe(403);
    expect(code(getResponse)).toBe('CROSS_SITE_BLOCKED');
    const postResponse = await post('/api/echo', { a: 1 }, { headers: { 'sec-fetch-site': site } });
    expect(postResponse.statusCode).toBe(403);
    expect(code(postResponse)).toBe('CROSS_SITE_BLOCKED');
  });

  it.each(['same-origin', 'none'])('accepts %s', async (site) => {
    const { get } = await makeApp();
    expect((await get('/api/health', { headers: { 'sec-fetch-site': site } })).statusCode).toBe(200);
  });
});

describe('defence 4: requests with effects', () => {
  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('%s without X-Learnish-Client is rejected', async (method) => {
    const { call } = await makeApp();
    const response = await call(method, '/api/echo', { payload: method === 'DELETE' ? undefined : { a: 1 }, headers: { 'x-learnish-client': undefined } });
    expect(response.statusCode).toBe(403);
    expect(code(response)).toBe('CROSS_SITE_BLOCKED');
  });

  it('rejects a wrong value of the header', async () => {
    const { post } = await makeApp();
    expect((await post('/api/echo', { a: 1 }, { headers: { 'x-learnish-client': '0' } })).statusCode).toBe(403);
  });

  it('rejects a foreign Origin even with the header', async () => {
    const { post } = await makeApp();
    for (const origin of ['https://evil.example.com', 'http://localhost:9999', 'null', 'http://127.0.0.1']) {
      const response = await post('/api/echo', { a: 1 }, { headers: { origin } });
      expect(response.statusCode, origin).toBe(403);
      expect(code(response)).toBe('CROSS_SITE_BLOCKED');
    }
  });

  it('accepts the own origin, or no Origin', async () => {
    const { post } = await makeApp();
    expect((await post('/api/echo', { a: 1 }, { headers: { origin: `http://127.0.0.1:${PORT}` } })).statusCode).toBe(200);
    expect((await post('/api/echo', { a: 1 }, { headers: { origin: `http://localhost:${PORT}` } })).statusCode).toBe(200);
    expect((await post('/api/echo', { a: 1 })).statusCode).toBe(200);
  });

  it('accepts the dev origin only in development mode', async () => {
    const prod = await makeApp();
    expect((await prod.post('/api/echo', {}, { headers: { origin: 'http://localhost:5173', host: 'localhost:5173' } })).statusCode).toBe(403);
    const dev = await makeApp({ dev: true });
    expect((await dev.post('/api/echo', {}, { headers: { origin: 'http://localhost:5173', host: 'localhost:5173' } })).statusCode).toBe(200);
  });

  it('GET does not need the header', async () => {
    const { get } = await makeApp();
    expect((await get('/api/health')).statusCode).toBe(200);
  });
});

describe('defence 5: no CORS', () => {
  it('does not accept preflight requests and sends no Access-Control headers', async () => {
    const { call } = await makeApp();
    const response = await call('OPTIONS', '/api/echo', { headers: { origin: 'https://evil.example.com', 'access-control-request-method': 'POST', 'access-control-request-headers': 'x-learnish-client' } });
    expect(response.statusCode).toBe(404);
    expect(Object.keys(response.headers).filter((h) => h.startsWith('access-control-'))).toEqual([]);
  });

  it('no response carries Access-Control headers', async () => {
    const { get, post } = await makeApp();
    const responses = [
      await get('/api/health', { headers: { origin: 'https://evil.example.com' } }),
      await get('/api/nothing'),
      await get('/api/health', { headers: { host: 'evil.example.com' } }),
      await post('/api/echo', { a: 1 }, { headers: { origin: 'https://evil.example.com' } }),
      await post('/api/echo', { a: 1 }, { headers: { origin: `http://127.0.0.1:${PORT}` } }),
    ];
    for (const response of responses) {
      expect(Object.keys(response.headers).filter((h) => h.startsWith('access-control-'))).toEqual([]);
    }
  });
});

describe('defence 6: content type', () => {
  it('rejects text/plain on JSON routes with 415', async () => {
    const { call } = await makeApp();
    const response = await call('POST', '/api/echo', { payload: '{"a":1}', headers: { 'content-type': 'text/plain' } });
    expect(response.statusCode).toBe(415);
    expect(code(response)).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it.each(['application/x-www-form-urlencoded', 'multipart/form-data; boundary=x', 'application/xml'])('rejects %s', async (type) => {
    const { call } = await makeApp();
    expect((await call('POST', '/api/echo', { payload: 'a=1', headers: { 'content-type': type } })).statusCode).toBe(415);
  });

  it('rejects audio on a JSON route', async () => {
    const { call } = await makeApp();
    const response = await call('POST', '/api/echo', { payload: Buffer.from('abc'), headers: { 'content-type': 'audio/webm' } });
    expect(response.statusCode).toBe(415);
  });

  it('reports invalid JSON as a validation error and accepts an empty JSON body', async () => {
    const { call } = await makeApp();
    const bad = await call('POST', '/api/echo', { payload: '{nope', headers: { 'content-type': 'application/json' } });
    expect(bad.statusCode).toBe(400);
    expect(code(bad)).toBe('VALIDATION_ERROR');
    const empty = await call('POST', '/api/echo', { payload: '', headers: { 'content-type': 'application/json' } });
    expect(empty.statusCode).toBe(200);
    expect(empty.json().body).toEqual({});
  });

  it('rejects a JSON body over 1 MB', async () => {
    const { call } = await makeApp();
    const response = await call('POST', '/api/echo', { payload: JSON.stringify({ text: 'x'.repeat(1024 * 1024 + 10) }), headers: { 'content-type': 'application/json' } });
    expect(response.statusCode).toBe(413);
    expect(code(response)).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('defence 7: security headers', () => {
  it('sets them on every response, errors included', async () => {
    const { get } = await makeApp();
    for (const response of [await get('/api/health'), await get('/api/nothing'), await get('/api/health', { headers: { host: 'evil.example.com' } })]) {
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(response.headers[name.toLowerCase()], name).toBe(value);
    }
  });

  it('has the policy of ARCHITECTURE §11', async () => {
    const { get } = await makeApp();
    const { headers } = await get('/api/health');
    expect(headers['content-security-policy']).toBe("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('no-referrer');
    expect(headers['cross-origin-opener-policy']).toBe('same-origin');
    expect(headers['cross-origin-resource-policy']).toBe('same-origin');
    expect(headers['permissions-policy']).toBe('microphone=(self), camera=(), geolocation=()');
  });
});

describe('defence 12: errors', () => {
  it('an unexpected error returns a generic 500 with no trace', async () => {
    const { app, get } = await makeApp();
    app.get('/api/boom', async () => {
      throw new Error('secret database path C:\\Users\\chris\\data');
    });
    const response = await get('/api/boom');
    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({ error: { code: 'INTERNAL', message: 'Ha ocurrido un error inesperado.', details: {} } });
    expect(response.body).not.toMatch(/secret|stack|at |node_modules|chris/);
  });

  it('unknown API routes return the JSON envelope', async () => {
    const { get } = await makeApp();
    const response = await get('/api/does-not-exist');
    expect(response.statusCode).toBe(404);
    expect(code(response)).toBe('NOT_FOUND');
  });
});
