// Configuration (ARCHITECTURE §3.1 and §9.2).
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const AI_MODEL = 'claude-opus-5-5';
export const APP_VERSION = '2.0.0';
export const DEFAULT_PORT = 5317;
export const DEV_ORIGIN_PORT = 5173;
/** The server only ever listens here; it is not configurable. */
export const HOST = '127.0.0.1';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * @param {{ port?: number, dataDir?: string, contentDir?: string, clientDist?: string, dev?: boolean, sqliteDriver?: string, noBrowser?: boolean }} [options]
 * @param {Record<string, string|undefined>} [env]
 */
export function loadConfig(options = {}, env = process.env) {
  const portFromEnv = env.LEARNISH_PORT ? Number(env.LEARNISH_PORT) : undefined;
  const port = options.port ?? portFromEnv ?? DEFAULT_PORT;
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`Puerto no válido: ${options.port ?? env.LEARNISH_PORT}`);
  return {
    port,
    host: HOST,
    dataDir: resolve(options.dataDir ?? env.LEARNISH_DATA_DIR ?? resolve(repoRoot, 'data')),
    contentDir: resolve(options.contentDir ?? env.LEARNISH_CONTENT_DIR ?? resolve(repoRoot, 'content')),
    clientDist: resolve(options.clientDist ?? resolve(repoRoot, 'client', 'dist')),
    dev: options.dev ?? (env.LEARNISH_DEV === '1' || process.argv.includes('--dev')),
    sqliteDriver: options.sqliteDriver ?? env.LEARNISH_SQLITE_DRIVER ?? 'auto',
    noBrowser: options.noBrowser ?? env.LEARNISH_NO_BROWSER === '1',
    aiModel: AI_MODEL,
    version: APP_VERSION,
    repoRoot,
  };
}
