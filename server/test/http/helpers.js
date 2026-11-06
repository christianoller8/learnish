import { buildApp } from '../../src/http/app.js';
import { makeEnv } from '../services/helpers.js';

export const PORT = 5317;

/**
 * An application over the in-memory adapters.
 * `call()` sends requests as the real client does: right host, plus the app header and JSON content type
 * on requests with effects. Override or remove any header with the `headers` option (undefined removes).
 */
export async function makeApp({ dev = false, config = {}, logger = false } = {}) {
  const env = makeEnv();
  const app = await buildApp({ services: env.services, config: { port: PORT, dev, clientDist: undefined, ...config }, logger });
  // Probe routes used by the security tests (the real routes are covered by routes.test.js).
  for (const method of ['post', 'put', 'patch', 'delete']) app[method]('/api/echo', async (request) => ({ body: request.body ?? null }));
  const call = (method, url, { payload, headers = {}, ...rest } = {}) => {
    const effect = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
    const base = { host: `127.0.0.1:${PORT}`, ...(effect ? { 'x-learnish-client': '1' } : {}), ...(effect && payload !== undefined && typeof payload === 'object' && !Buffer.isBuffer(payload) ? { 'content-type': 'application/json' } : {}) };
    const merged = { ...base, ...headers };
    for (const key of Object.keys(merged)) if (merged[key] === undefined) delete merged[key];
    return app.inject({ method, url, headers: merged, payload, ...rest });
  };
  return { app, env, call, get: (url, options) => call('GET', url, options), post: (url, payload, options) => call('POST', url, { payload, ...options }) };
}

export const json = (response) => response.json();
