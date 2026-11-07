// Every route with effects goes through the client-header and Origin checks, and declares closed schemas (MEJORAS "Convenciones").
import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/http/app.js';
import { makeEnv } from '../services/helpers.js';
import { PORT } from './helpers.js';

const EFFECT_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

async function appWithRouteList() {
  const env = makeEnv();
  /** @type {{ method: string, url: string, schema: object|undefined, config: object|undefined }[]} */
  const routes = [];
  const app = await buildApp({
    services: env.services,
    config: { port: PORT, dev: false, clientDist: undefined },
    logger: false,
    beforeRoutes: (instance) => {
      instance.addHook('onRoute', (route) => {
        for (const method of [route.method].flat()) routes.push({ method, url: route.url, schema: route.schema, config: route.config });
      });
    },
  });
  return { app, routes };
}

// A concrete URL for a parametrised route; the security hook answers before any validation.
const concrete = (url) => url.replace(/:\w+/g, '1');

describe('every route with effects', () => {
  it('registers a meaningful set of mutating routes (the walk is not empty)', async () => {
    const { routes } = await appWithRouteList();
    const mutating = routes.filter((r) => EFFECT_METHODS.has(r.method) && r.url.startsWith('/api'));
    expect(mutating.length).toBeGreaterThanOrEqual(25);
    expect(mutating.map((r) => `${r.method} ${r.url}`)).toEqual(expect.arrayContaining(['PATCH /api/profile', 'POST /api/album/seen', 'PUT /api/settings/ai/key']));
  });

  it('answers 403 CROSS_SITE_BLOCKED when X-Learnish-Client is missing', async () => {
    const { app, routes } = await appWithRouteList();
    const mutating = routes.filter((r) => EFFECT_METHODS.has(r.method));
    for (const { method, url } of mutating) {
      const response = await app.inject({ method, url: concrete(url), headers: { host: `127.0.0.1:${PORT}`, 'content-type': 'application/json' }, payload: {} });
      expect([method, url, response.statusCode]).toEqual([method, url, 403]);
      expect(response.json().error.code).toBe('CROSS_SITE_BLOCKED');
    }
  });

  it('answers 403 for a wrong header value and for a foreign Origin', async () => {
    const { app, routes } = await appWithRouteList();
    const mutating = routes.filter((r) => EFFECT_METHODS.has(r.method));
    for (const { method, url } of mutating) {
      const wrongValue = await app.inject({ method, url: concrete(url), headers: { host: `127.0.0.1:${PORT}`, 'x-learnish-client': '0', 'content-type': 'application/json' }, payload: {} });
      expect([method, url, wrongValue.statusCode]).toEqual([method, url, 403]);
      const foreign = await app.inject({ method, url: concrete(url), headers: { host: `127.0.0.1:${PORT}`, origin: 'https://evil.example.com', 'x-learnish-client': '1', 'content-type': 'application/json' }, payload: {} });
      expect([method, url, foreign.statusCode]).toEqual([method, url, 403]);
    }
  });

  it('refuses a foreign Host on every mutating route', async () => {
    const { app, routes } = await appWithRouteList();
    for (const { method, url } of routes.filter((r) => EFFECT_METHODS.has(r.method))) {
      const response = await app.inject({ method, url: concrete(url), headers: { host: 'evil.example.com', 'x-learnish-client': '1', 'content-type': 'application/json' }, payload: {} });
      expect([method, url, response.statusCode]).toEqual([method, url, 403]);
    }
  });

  it('declares a closed JSON Schema (additionalProperties: false) for every JSON body', async () => {
    const { routes } = await appWithRouteList();
    const open = routes
      .filter((r) => EFFECT_METHODS.has(r.method) && r.schema?.body)
      .filter((r) => r.schema.body.additionalProperties !== false)
      .map((r) => `${r.method} ${r.url}`);
    expect(open).toEqual([]);
  });

  it('GET routes need no client header (they have no effects)', async () => {
    const { app } = await appWithRouteList();
    const response = await app.inject({ method: 'GET', url: '/api/health', headers: { host: `127.0.0.1:${PORT}` } });
    expect(response.statusCode).toBe(200);
  });
});
