// Configuration (ARCHITECTURE §3.1 and §9.2).
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Model per AI feature (MEJORAS §2.7). Writing, generation and Speaking need the strongest model; explanations are short. */
export const AI_MODELS = Object.freeze({
  writing: 'claude-opus-5-5',
  explain: 'claude-haiku-5-5',
  generate: 'claude-opus-5-5',
  speaking: 'claude-opus-5-5',
});
/** Alias kept for the Writing code that predates the per-feature table. */
export const AI_MODEL = AI_MODELS.writing;
/** Billable calls per day and feature. */
export const AI_LIMITS = Object.freeze({ writing: 20, explain: 30, generate: 5, speaking: 10 });
/** `output_config.effort` per feature (Writing keeps the request it already sends). */
export const AI_EFFORT = Object.freeze({ explain: 'medium', generate: 'high', speaking: 'high' });
export const AI_TIMEOUTS_MS = Object.freeze({ writing: 120_000, explain: 30_000, generate: 240_000, speaking: 120_000 });
/** US dollars per million tokens, to show an orientative spend in Settings. */
export const AI_PRICES_USD_PER_MTOK = Object.freeze({
  'claude-opus-5-5': Object.freeze({ input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 }),
  'claude-haiku-5-5': Object.freeze({ input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 }),
  'claude-sonnet-5-5': Object.freeze({ input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 }),
});
export const APP_VERSION = '2.1.0';
export const DEFAULT_PORT = 5317;
export const DEV_ORIGIN_PORT = 5173;
/** The server only ever listens here; it is not configurable. */
export const HOST = '127.0.0.1';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * @param {{ port?: number, dataDir?: string, contentDir?: string, clientDist?: string, dev?: boolean, sqliteDriver?: string, noBrowser?: boolean, aiFake?: boolean, secretCipher?: string }} [options]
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
    /** `LEARNISH_AI_FAKE=1`: a simulated Claude for end-to-end tests; it never calls Anthropic. */
    aiFake: options.aiFake ?? env.LEARNISH_AI_FAKE === '1',
    /** `LEARNISH_SECRET_CIPHER=dpapi|aes-gcm` forces the cipher of the API key; 'auto' picks by platform. */
    secretCipher: options.secretCipher ?? env.LEARNISH_SECRET_CIPHER ?? 'auto',
    aiModel: AI_MODEL,
    version: APP_VERSION,
    repoRoot,
  };
}
