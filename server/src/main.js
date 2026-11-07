// Composition root and entry point (ARCHITECTURE §3.1).
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createAnthropicClient, createFakeAnthropicClient } from './adapters/anthropic/index.js';
import { loadContent } from './adapters/content/index.js';
import { backupDatabase, createSqliteAdapters, hasPendingMigrations, migrate, openDatabase, plainCipher } from './adapters/sqlite/index.js';
import { createClientErrorLog, createRecordingStorage } from './adapters/storage/index.js';
import { systemClock } from './clock.js';
import { AI_LIMITS, AI_MODEL, AI_MODELS, AI_TIMEOUTS_MS, HOST, loadConfig } from './config.js';
import { AiError, DomainError } from './domain/errors.js';
import { buildApp, loggerOptions } from './http/app.js';
import { startLegacyBridge } from './legacy-bridge/index.js';
import { createServices } from './services/index.js';
import { installShutdown } from './shutdown.js';

/**
 * Starts LEARNISH: database, content, services, HTTP server and (when it applies) the migration bridge.
 * @param {Parameters<typeof loadConfig>[0] & { clock?: object, logger?: object|boolean, bridge?: object|false }} [options]
 * @returns {Promise<{ app: import('fastify').FastifyInstance, url: string, port: number, config: object, contentReport: object, bridge: object|null, driver: string, adapters: object, close: () => Promise<void> }>}
 */
export async function startServer(options = {}) {
  const config = loadConfig(options);
  const clock = options.clock ?? systemClock;
  const log = options.log ?? { info: () => {}, warn: () => {}, error: () => {} };

  const dirs = { recordings: join(config.dataDir, 'recordings'), backups: join(config.dataDir, 'backups'), logs: join(config.dataDir, 'logs') };
  for (const dir of [config.dataDir, ...Object.values(dirs)]) mkdirSync(dir, { recursive: true });

  const filename = join(config.dataDir, 'learnish.db');
  const existed = existsSync(filename);
  const db = await openDatabase({ filename, driver: config.sqliteDriver });
  const today = clock.today();
  if (existed && hasPendingMigrations(db)) backupDatabase({ db, dir: dirs.backups, label: 'pre-migration', today });
  migrate(db);
  backupDatabase({ db, dir: dirs.backups, label: 'daily', today });

  // SRV-CORE swaps `plainCipher` for the DPAPI / AES-GCM cipher chosen by `config.secretCipher` (R16).
  const adapters = createSqliteAdapters(db, { clock, DomainError, cipher: plainCipher });
  // No AI call survives a restart: anything still pending would otherwise block retries forever.
  adapters.writing.expirePendingAi({ olderThan: Number.MAX_SAFE_INTEGER, errorCode: 'AI_UNAVAILABLE', finishedAt: clock.now() });
  adapters.aiUsage.expirePending({ olderThan: Number.MAX_SAFE_INTEGER, finishedAt: clock.now() });
  const storage = createRecordingStorage({ dir: dirs.recordings });
  const errorLog = createClientErrorLog({ dir: dirs.logs });
  const ai = config.aiFake ? createFakeAnthropicClient({ AiError }) : createAnthropicClient({ models: AI_MODELS, timeouts: AI_TIMEOUTS_MS, AiError });
  if (config.aiFake) log.warn('IA simulada (solo pruebas)');

  const report = loadContent({ contentDir: config.contentDir, adapters, clock, logger: log });
  const contentReport = { ok: report.ok, errorCount: report.errorCount };
  const driver = db.driverName;

  const services = createServices({
    adapters,
    clock,
    storage,
    errorLog,
    ai,
    config: { aiModel: AI_MODEL, aiModels: AI_MODELS, aiLimits: AI_LIMITS, aiFake: config.aiFake, version: config.version, sqliteDriver: driver },
    contentReport,
  });
  const app = await buildApp({ services, config, logger: options.logger ?? false });
  await app.listen({ host: HOST, port: config.port });
  config.port = app.server.address().port;
  const url = `http://${HOST}:${config.port}`;

  const bridge = options.bridge === false ? null : await startLegacyBridge({ services, adapters, config, clock, logger: log, ...(options.bridge ?? {}) });

  let closing = null;
  const close = () => {
    closing ??= (async () => {
      await bridge?.close();
      await app.close();
      db.close();
    })();
    return closing;
  };
  return { app, url, port: config.port, config, contentReport, report, bridge, driver, adapters, close };
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  const log = { info: (m) => console.log(m), warn: (m) => console.warn(m), error: (m) => console.error(m) };
  startServer({ log, logger: loggerOptions() })
    .then(({ url, close }) => {
      console.log(`LEARNISH escuchando en ${url}`);
      installShutdown({ close });
    })
    .catch((error) => {
      console.error(error.code === 'EADDRINUSE' ? `El puerto ${process.env.LEARNISH_PORT ?? 5317} ya está en uso.` : error);
      process.exit(1);
    });
}
