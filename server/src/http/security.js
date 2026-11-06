// Localhost defences (ARCHITECTURE §11, rows 2 to 7).
import { DEV_ORIGIN_PORT } from '../config.js';
import { sendError } from './errors.js';

export const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
};

const EFFECT_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Hosts (with port) the server answers to. The port is read on each request: tests listen on port 0. */
export function allowedHosts(config) {
  const ports = [config.port, ...(config.dev ? [DEV_ORIGIN_PORT] : [])];
  return new Set(ports.flatMap((port) => [`127.0.0.1:${port}`, `localhost:${port}`]));
}

export function allowedOrigins(config) {
  return new Set([...allowedHosts(config)].map((host) => `http://${host}`));
}

/** Registers the request hooks and the security headers. */
export function registerSecurity(app, config) {
  app.addHook('onRequest', async (request, reply) => {
    if (!allowedHosts(config).has(String(request.headers.host ?? '').toLowerCase())) {
      return sendError(reply, 'FORBIDDEN_HOST', 'Este servidor solo responde en este ordenador.');
    }
    const blocked = (message) => sendError(reply, 'CROSS_SITE_BLOCKED', message);
    const fetchSite = request.headers['sec-fetch-site'];
    if (request.url.startsWith('/api') && fetchSite !== undefined && fetchSite !== 'same-origin' && fetchSite !== 'none') {
      return blocked('Petición bloqueada: viene de otra web.');
    }
    if (EFFECT_METHODS.has(request.method)) {
      if (request.headers['x-learnish-client'] !== '1') return blocked('Falta la cabecera de seguridad de la aplicación.');
      const { origin } = request.headers;
      if (origin !== undefined && !allowedOrigins(config).has(origin)) return blocked('Petición bloqueada: origen no permitido.');
    }
    return undefined;
  });

  app.addHook('onSend', async (request, reply, payload) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) reply.header(name, value);
    return payload;
  });
}
