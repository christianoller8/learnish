// Composition root and entry point (ARCHITECTURE §3.1).
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createAnthropicClient, createFakeAnthropicClient } from './adapters/anthropic/index.js';
import { loadContent } from './adapters/content/index.js';
import { createSecretCipher } from './adapters/keycipher/index.js';
import { backupDatabase, createSqliteAdapters, hasPendingMigrations, migrate, openDatabase } from './adapters/sqlite/index.js';
import { scrubBackupSecrets } from './adapters/sqlite/backup.js';
import { createClientErrorLog, createRecordingStorage } from './adapters/storage/index.js';
import { systemClock } from './clock.js';
import { AI_LIMITS, AI_MODEL, AI_MODELS, AI_TIMEOUTS_MS, HOST, loadConfig } from './config.js';
import { AiError, DomainError } from './domain/errors.js';
import { buildApp, loggerOptions } from './http/app.js';
import { startLegacyBridge } from './legacy-bridge/index.js';
import { createServices } from './services/index.js';
import { createDayTicker } from './scheduler.js';
import { acquireInstanceLock } from './instance-lock.js';
import { installShutdown } from './shutdown.js';

/**
 * Starts LEARNISH: database, content, services, HTTP server and (when it applies) the migration bridge.
 * @param {Parameters<typeof loadConfig>[0] & { clock?: object, logger?: object|boolean, bridge?: object|false, cipher?: import('./types.js').SecretCipher, tickIntervalMs?: number }} [options]
 * @returns {Promise<{ app: import('fastify').FastifyInstance, url: string, port: number, config: object, contentReport: object, bridge: object|null, driver: string, adapters: object, dayTicker: ReturnType<typeof createDayTicker>, close: () => Promise<void> }>}
 */
export async function startServer(options = {}) {
  // One instance per data folder, taken before any database work (a second one fails with LEARNISH_ALREADY_RUNNING).
  const lock = acquireInstanceLock(loadConfig(options).dataDir);
  const undo = [];
  try {
    const started = await boot(options, undo);
    const close = started.close;
    started.close = () => close().finally(() => lock.release());
    return started;
  } catch (error) {
    for (const step of undo.reverse()) {
      try {
        await step();
      } catch {
        // best effort: the start already failed
      }
    }
    lock.release();
    throw error;
  }
}

/** @param {object} options @param {Array<() => unknown>} undo cleanup steps to run if the start fails */
async function boot(options, undo) {
  const config = loadConfig(options);
  const clock = options.clock ?? systemClock;
  const log = options.log ?? { info: () => {}, warn: () => {}, error: () => {} };

  const dirs = { recordings: join(config.dataDir, 'recordings'), backups: join(config.dataDir, 'backups'), logs: join(config.dataDir, 'logs') };
  for (const dir of [config.dataDir, ...Object.values(dirs)]) mkdirSync(dir, { recursive: true });

  const filename = join(config.dataDir, 'learnish.db');
  const existed = existsSync(filename);
  const db = await openDatabase({ filename, driver: config.sqliteDriver });
  undo.push(() => db.close());
  const today = clock.today();
  if (existed && hasPendingMigrations(db)) backupDatabase({ db, dir: dirs.backups, label: 'pre-migration', today });
  migrate(db);

  // R16: the Anthropic key is sealed with DPAPI or AES-GCM. A key still in the clear is re-sealed now, the freed pages
  // are purged, and every older copy that still holds it is scrubbed BEFORE the first daily copy of this run is made.
  const cipher = options.cipher ?? createCipher({ config, log });
  const adapters = createSqliteAdapters(db, { clock, DomainError, cipher, warn: (message) => log.warn(message) });
  try {
    if (adapters.secrets.ensureEncrypted()) {
      db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
      db.exec('VACUUM');
      db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); // VACUUM goes through the WAL: this writes the clean pages over the old ones
    }
  } catch (error) {
    // A broken cipher (bad secret.key, PowerShell error) must not stop the app: the key stays as it is and the AI reports it.
    log.warn(`No he podido cifrar la clave de Anthropic: ${error.message}. La IA no estará disponible hasta que vuelvas a guardarla en Ajustes.`);
  }
  await scrubBackupSecrets({
    dir: dirs.backups,
    openDatabase: ({ filename: file }) => openDatabase({ filename: file, driver: config.sqliteDriver, wal: false }), // inspect without rewriting the header of untouched copies
    onError: (file, error) => log.warn(`No he podido revisar la copia ${file}: ${error.message}`),
  });
  // A failed daily copy (antivirus lock, full disk) is a warning: only the pre-migration copy blocks the start.
  const dailyBackup = (day) => {
    try {
      backupDatabase({ db, dir: dirs.backups, label: 'daily', today: day });
    } catch (error) {
      log.warn(`No he podido hacer la copia diaria: ${error.message}`);
    }
  };
  dailyBackup(today);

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
    log,
  });
  // A protector can only be spent on a day that is already over: settle once now and again on every day change (R11).
  const settle = (day) => services.gamification.settleStreak(day);
  try {
    settle(today);
  } catch (error) {
    log.error(`No he podido ajustar la racha: ${error.message}`);
  }
  // R4: the daily copy also happens when the app stays open across midnight (the copy is idempotent per day).
  const dayTicker = createDayTicker({
    clock,
    intervalMs: options.tickIntervalMs,
    onTick: (day) => {
      // Each step is isolated and the streak goes first: a failed copy must not skip the settlement.
      try {
        settle(day);
      } catch (error) {
        log.error(`No he podido ajustar la racha: ${error.message}`);
      }
      dailyBackup(day);
    },
    onError: (error) => log.error(`Tarea diaria fallida: ${error.message}`),
  });
  const app = await buildApp({ services, config, logger: options.logger ?? false });
  undo.push(() => app.close());
  await app.listen({ host: HOST, port: config.port });
  config.port = app.server.address().port;
  const url = `http://${HOST}:${config.port}`;

  const bridge = options.bridge === false ? null : await startLegacyBridge({ services, adapters, config, clock, logger: log, ...(options.bridge ?? {}) });

  dayTicker.start();

  let closing = null;
  const close = () => {
    closing ??= (async () => {
      dayTicker.stop();
      await bridge?.close();
      await app.close();
      db.close();
    })();
    return closing;
  };
  return { app, url, port: config.port, config, contentReport, report, bridge, driver, adapters, dayTicker, close };
}

/**
 * The cipher of the API key (R16): DPAPI on Windows when its self-test passes, AES-256-GCM otherwise (adapters/keycipher).
 * The key is never stored in the clear.
 */
function createCipher({ config, log }) {
  return createSecretCipher({ env: { ...process.env, LEARNISH_SECRET_CIPHER: config.secretCipher === 'auto' ? undefined : config.secretCipher }, dataDir: config.dataDir, warn: (message) => log.warn(message) });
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
