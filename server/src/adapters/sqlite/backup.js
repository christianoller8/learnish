// Daily and pre-migration copies of the database with VACUUM INTO (ARCHITECTURE §4.2).
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { schemaVersion } from './migrate.js';

const DAILY_PATTERN = /^learnish-\d{4}-\d{2}-\d{2}\.db$/;
const PRE_MIGRATION_PATTERN = /^pre-migration-v\d+-\d{8}T\d{6}Z(-\d+)?\.db$/;

/** `20261105T143015Z` from an epoch in ms (UTC, so the name does not depend on the machine's zone). */
const compactTimestamp = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

function prune(dir, pattern, keep) {
  const owned = readdirSync(dir).filter((name) => pattern.test(name)).sort();
  for (const name of owned.slice(0, Math.max(0, owned.length - keep))) rmSync(join(dir, name), { force: true });
}

function vacuumInto(db, target) {
  rmSync(target, { force: true });
  db.prepare('VACUUM INTO @target').run({ target });
}

/**
 * Copies the database with `VACUUM INTO`.
 * - `daily`: `learnish-YYYY-MM-DD.db`, at most once per `today` (tracked in `app_kv.last_backup_day`), keeps the `keep` newest.
 * - `pre-migration`: `pre-migration-v<schema version>-<UTC timestamp>.db`, keeps the `keep` newest.
 * Returns the path written, or null when the daily copy was already made today.
 * @param {{ db: import('./driver.js').Db, dir: string, label: 'daily'|'pre-migration', today: string, keep?: number, now?: number }} options
 * @returns {string | null}
 */
export function backupDatabase({ db, dir, label, today, keep = 7, now = Date.now() }) {
  if (label !== 'daily' && label !== 'pre-migration') {
    throw new Error(`Unknown backup label "${label}"; expected daily or pre-migration`);
  }
  mkdirSync(dir, { recursive: true });

  if (label === 'daily') {
    const last = db.prepare("SELECT value FROM app_kv WHERE key = 'last_backup_day'").get();
    if (last?.value === today) return null;
    const target = join(dir, `learnish-${today}.db`);
    vacuumInto(db, target);
    db.prepare("INSERT INTO app_kv (key, value) VALUES ('last_backup_day', @today) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run({ today });
    prune(dir, DAILY_PATTERN, keep);
    return target;
  }

  const base = `pre-migration-v${schemaVersion(db)}-${compactTimestamp(now)}`;
  let target = join(dir, `${base}.db`);
  for (let n = 2; existsSync(target); n += 1) target = join(dir, `${base}-${n}.db`);
  vacuumInto(db, target);
  prune(dir, PRE_MIGRATION_PATTERN, keep);
  return target;
}

/**
 * Removes the Anthropic key from every backup that still holds it in the clear (MEJORAS R16): copies made before
 * v2.1 (no `cipher` column, which includes the `pre-migration-v1-...` copy) and any row with `cipher = 'plain'`.
 * The row is deleted, the file is vacuumed and switched back to a single file (no `-wal`). Backups with an encrypted
 * key or no key are not touched (open them without the WAL switch, so their bytes stay identical). A file that cannot be opened is reported to `onError` and skipped.
 * `onProgress` is called with each file just before it is looked at (the caller keeps its instance lock fresh with it).
 * @param {{ dir: string, openDatabase: (options: { filename: string }) => Promise<import('./driver.js').Db>, onError?: (file: string, error: Error) => void, onProgress?: (file: string) => void }} options
 * @returns {Promise<string[]>} the files that were scrubbed
 */
export async function scrubBackupSecrets({ dir, openDatabase, onError = () => {}, onProgress = () => {} }) {
  if (!existsSync(dir)) return [];
  const scrubbed = [];
  for (const name of readdirSync(dir).filter((entry) => entry.endsWith('.db')).sort()) {
    const filename = join(dir, name);
    onProgress(filename);
    let db = null;
    try {
      db = await openDatabase({ filename });
      const columns = db.prepare('PRAGMA table_info(app_secret)').all().map((column) => column.name);
      if (columns.length > 0) {
        const where = columns.includes('cipher') ? " WHERE cipher = 'plain'" : '';
        if (db.prepare(`SELECT COUNT(*) AS n FROM app_secret${where}`).get().n > 0) {
          db.exec('DELETE FROM app_secret');
          db.exec('VACUUM');
          db.exec('PRAGMA journal_mode = DELETE');
          scrubbed.push(filename);
        }
      }
    } catch (error) {
      onError(filename, error);
    } finally {
      db?.close();
    }
    if (scrubbed.at(-1) === filename) {
      // A locked sidecar (Windows) must not abort startup; the row is already gone from the main file.
      for (const suffix of ['-wal', '-shm']) {
        try {
          rmSync(`${filename}${suffix}`, { force: true });
        } catch (error) {
          onError(`${filename}${suffix}`, error);
        }
      }
    }
  }
  return scrubbed;
}
