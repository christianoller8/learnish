// Static files of the built client (ARCHITECTURE §7.12).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import fastifyStatic from '@fastify/static';

export const MISSING_CLIENT_PAGE = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>LEARNISH</title></head>
<body style="font-family: system-ui, sans-serif; max-width: 36rem; margin: 4rem auto; padding: 0 1rem">
<h1>Falta compilar el cliente</h1>
<p>Ejecuta <code>npm run build</code> o abre <code>LEARNISH.bat</code> para que se prepare solo.</p>
</body></html>`;

const IMMUTABLE = 'public, max-age=31536000, immutable';

/**
 * Serves `client/dist` and falls back to `index.html` for unknown non-API GET paths.
 * Without a build, `/` explains how to create it.
 * @param {import('fastify').FastifyInstance} app
 * @param {{ clientDist?: string }} config
 */
export async function registerStatic(app, config) {
  const root = config.clientDist;
  if (!root || !existsSync(join(root, 'index.html'))) {
    app.get('/', async (request, reply) => reply.type('text/html; charset=utf-8').header('Cache-Control', 'no-cache').send(MISSING_CLIENT_PAGE));
    return;
  }
  await app.register(fastifyStatic, {
    root,
    cacheControl: false,
    setHeaders(res, filePath) {
      const normalized = String(filePath).replace(/\\/g, '/');
      const value = normalized.includes('/assets/') ? IMMUTABLE : 'no-cache';
      // @fastify/static 10 passes the Fastify reply; older versions pass the raw response.
      if (typeof res.header === 'function') res.header('Cache-Control', value);
      else res.setHeader('Cache-Control', value);
    },
  });
  app.decorate('serveIndex', (reply) => reply.sendFile('index.html'));
}
