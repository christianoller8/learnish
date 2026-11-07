// Fastify application: localhost defences, JSON Schema validation, error envelope and routes.
import Fastify from 'fastify';
import { errorBody, errorHandler } from './errors.js';
import { AUDIO_LIMIT, AUDIO_TYPES, JSON_LIMIT } from './limits.js';
import { registerRoutes } from './routes/index.js';
import { registerSecurity } from './security.js';
import { registerStatic } from './static.js';


/** Logger options that never record bodies and redact any API key. */
export function loggerOptions({ level = 'warn', stream } = {}) {
  return {
    level,
    ...(stream ? { stream } : {}),
    redact: { paths: ['apiKey', '*.apiKey', 'req.headers', 'req.body', 'body', 'res.headers'], censor: '[redacted]' },
    serializers: {
      req: (req) => ({ method: req.method, url: String(req.url).split('?')[0] }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
  };
}

/**
 * `beforeRoutes(app)` runs right before the routes are registered: tests use it to attach an `onRoute` hook that sees every route.
 * @param {{ services: object, config: { port: number, dev: boolean, clientDist?: string }, logger?: object|boolean, beforeRoutes?: (app: import('fastify').FastifyInstance) => void }} options
 */
export async function buildApp({ services, config, logger = false, beforeRoutes }) {
  const app = Fastify({
    logger,
    bodyLimit: AUDIO_LIMIT,
    // Unknown properties are rejected, not silently removed.
    ajv: { customOptions: { removeAdditional: false, coerceTypes: 'array', useDefaults: true, allErrors: false } },
  });

  app.removeAllContentTypeParsers();
  app.addContentTypeParser('application/json', { parseAs: 'string', bodyLimit: JSON_LIMIT }, (request, body, done) => {
    if (body === '') return done(null, {});
    try {
      return done(null, JSON.parse(body));
    } catch {
      const error = new Error('Invalid JSON body');
      error.code = 'FST_ERR_CTP_INVALID_JSON_BODY';
      error.statusCode = 400;
      return done(error);
    }
  });
  app.addContentTypeParser(AUDIO_TYPES, { parseAs: 'buffer', bodyLimit: AUDIO_LIMIT }, (request, body, done) => done(null, body));

  app.setErrorHandler(errorHandler);
  registerSecurity(app, config);

  // JSON routes only take application/json; audio is only accepted on the routes that declare it.
  app.addHook('preValidation', async (request, reply) => {
    if (request.body === undefined || request.routeOptions.config?.audio) return undefined;
    if (!String(request.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
      return reply.code(415).send(errorBody('UNSUPPORTED_MEDIA_TYPE', 'Tipo de contenido no admitido.'));
    }
    return undefined;
  });

  beforeRoutes?.(app);
  registerRoutes(app, services);
  await registerStatic(app, config);

  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith('/api')) return reply.code(404).send(errorBody('NOT_FOUND', 'No existe ese recurso.'));
    if ((request.method === 'GET' || request.method === 'HEAD') && app.hasDecorator('serveIndex')) return app.serveIndex(reply);
    return reply.code(404).type('text/plain; charset=utf-8').send('No encontrado');
  });
  return app;
}
