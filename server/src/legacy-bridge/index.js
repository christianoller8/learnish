// Migration bridge (ARCHITECTURE §9.3): a tiny server on port 5173 that reads the old localStorage
// (it lives on the origin http://localhost:5173) and sends it to the importer. It has the same defences
// as the main server, is loopback only and closes by itself.
import { createServer } from 'node:http';
import { DEV_ORIGIN_PORT } from '../config.js';
import { SECURITY_HEADERS } from '../http/security.js';
import { LEGACY_SOURCE_KEY } from '../services/system.js';

export const BRIDGE_PAGE_PATH = '/legacy-import';
export const BRIDGE_SCRIPT_PATH = '/legacy-import.js';
export const BRIDGE_TIMEOUT_MS = 10 * 60 * 1000;
const MAX_BODY = 1024 * 1024;

const PAGE = (target) => `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>LEARNISH</title></head>
<body data-target="${target}" style="font-family: system-ui, sans-serif; max-width: 32rem; margin: 4rem auto; padding: 0 1rem">
<h1>Preparando LEARNISH…</h1>
<p>Estamos trayendo tu progreso de la versión anterior. Un momento.</p>
<script src="${BRIDGE_SCRIPT_PATH}"></script>
</body></html>`;

const SCRIPT = `(async () => {
  let state = null;
  try {
    const raw = localStorage.getItem('${LEGACY_SOURCE_KEY}');
    state = raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.warn('LEARNISH: no se ha podido leer el estado antiguo', error);
  }
  try {
    await fetch('${BRIDGE_PAGE_PATH}', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-learnish-client': '1' },
      body: JSON.stringify({ sourceKey: '${LEGACY_SOURCE_KEY}', state }),
    });
  } catch (error) {
    console.warn('LEARNISH: no se ha podido enviar el estado antiguo', error);
  }
  location.replace(document.body.dataset.target);
})();
`;

const listen = (server, port, host) => new Promise((resolve) => {
  server.once('error', () => resolve(false));
  server.listen({ port, host }, () => resolve(true));
});

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) tooLarge = true; // keep draining so the answer can be delivered
      else chunks.push(chunk);
    });
    request.on('end', () => (tooLarge ? reject(Object.assign(new Error('too large'), { status: 413 })) : resolve(Buffer.concat(chunks).toString('utf8'))));
    request.on('error', reject);
  });
}

/**
 * Starts the bridge when it applies, otherwise returns null.
 * It applies only outside development, when nothing was imported, when it did not already finish
 * and when port 5173 is free on 127.0.0.1 or [::1].
 *
 * @param {{ services: object, adapters: { kv: object }, config: { dev: boolean, port: number },
 *   port?: number, hosts?: string[], timeoutMs?: number, clock?: { now(): number }, logger?: { info?: Function } }} options
 * @returns {Promise<{ port: number, url: string, closed: Promise<void>, close: () => Promise<void> } | null>}
 */
export async function startLegacyBridge({ services, adapters, config, port = DEV_ORIGIN_PORT, hosts = ['127.0.0.1', '::1'], timeoutMs = BRIDGE_TIMEOUT_MS, clock = { now: Date.now }, logger }) {
  if (config.dev) return null;
  if (services.migration.status().status !== 'pending') return null;
  if (adapters.kv.get('legacy_bridge_done_at')) return null;

  const target = `http://127.0.0.1:${config.port}/#/welcome`;
  let boundPort = port;
  const servers = [];
  let finish;
  const closed = new Promise((resolve) => {
    finish = resolve;
  });
  let timer = null;
  let isClosed = false;

  const allowedHosts = () => new Set([`localhost:${boundPort}`, `127.0.0.1:${boundPort}`]);
  const send = (response, status, type, body) => {
    response.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': type, 'Cache-Control': 'no-store' });
    response.end(body);
  };
  const sendJson = (response, status, payload) => send(response, status, 'application/json; charset=utf-8', JSON.stringify(payload));

  async function close() {
    if (isClosed) return;
    isClosed = true;
    clearTimeout(timer);
    await Promise.all(servers.map((server) => new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections?.();
    })));
    finish();
  }

  async function handle(request, response) {
    if (!allowedHosts().has(String(request.headers.host ?? '').toLowerCase())) {
      return sendJson(response, 403, { error: { code: 'FORBIDDEN_HOST', message: 'Host no permitido.' } });
    }
    const url = String(request.url).split('?')[0];
    if (request.method === 'GET' && url === BRIDGE_PAGE_PATH) return send(response, 200, 'text/html; charset=utf-8', PAGE(target));
    if (request.method === 'GET' && url === BRIDGE_SCRIPT_PATH) return send(response, 200, 'text/javascript; charset=utf-8', SCRIPT);
    if (request.method === 'POST' && url === BRIDGE_PAGE_PATH) {
      const fetchSite = request.headers['sec-fetch-site'];
      const origins = new Set([...allowedHosts()].map((host) => `http://${host}`));
      if ((fetchSite !== undefined && fetchSite !== 'same-origin' && fetchSite !== 'none')
        || request.headers['x-learnish-client'] !== '1'
        || (request.headers.origin !== undefined && !origins.has(request.headers.origin))) {
        return sendJson(response, 403, { error: { code: 'CROSS_SITE_BLOCKED', message: 'Petición bloqueada.' } });
      }
      if (!String(request.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
        return sendJson(response, 415, { error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Tipo de contenido no admitido.' } });
      }
      let body;
      try {
        body = JSON.parse((await readBody(request)) || '{}');
      } catch (error) {
        return error.status === 413
          ? sendJson(response, 413, { error: { code: 'PAYLOAD_TOO_LARGE', message: 'Cuerpo demasiado grande.' } })
          : sendJson(response, 400, { error: { code: 'VALIDATION_ERROR', message: 'JSON no válido.' } });
      }
      if (!body || typeof body !== 'object' || body.sourceKey !== LEGACY_SOURCE_KEY) {
        return sendJson(response, 400, { error: { code: 'VALIDATION_ERROR', message: 'Datos no válidos.' } });
      }
      try {
        const result = services.migration.importLegacy({ sourceKey: body.sourceKey, state: body.state ?? {} });
        adapters.kv.set('legacy_bridge_done_at', String(clock.now()));
        sendJson(response, 200, { status: result.status });
      } catch (error) {
        sendJson(response, 500, { error: { code: 'INTERNAL', message: 'No se ha podido importar.' } });
        logger?.info?.(`legacy bridge: ${error.message}`);
      }
      setImmediate(close);
      return undefined;
    }
    return sendJson(response, 404, { error: { code: 'NOT_FOUND', message: 'No existe.' } });
  }

  for (const host of hosts) {
    const server = createServer((request, response) => {
      handle(request, response).catch(() => send(response, 500, 'text/plain', 'error'));
    });
    if (await listen(server, port === 0 && servers.length > 0 ? boundPort : port, host)) {
      if (port === 0 && servers.length === 0) boundPort = server.address().port;
      servers.push(server);
    }
  }
  if (servers.length === 0) return null;
  if (port === 0) boundPort = servers[0].address().port;

  timer = setTimeout(() => {
    logger?.info?.('legacy bridge: closed after the time limit');
    close();
  }, timeoutMs);
  timer.unref?.();
  return { port: boundPort, url: `http://localhost:${boundPort}${BRIDGE_PAGE_PATH}`, closed, close };
}
