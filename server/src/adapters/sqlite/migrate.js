// Numbered SQL migrations driven by PRAGMA user_version (ARCHITECTURE §4.2).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_DIR = fileURLToPath(new URL('./migrations/', import.meta.url));
const FILE_PATTERN = /^(\d{3})_[a-z0-9_]+\.sql$/;

/**
 * Migration files of a folder, ordered, checking that the numbers are contiguous from 1.
 * @param {string} dir
 * @returns {{ version: number, name: string, sql: string }[]}
 */
function readMigrations(dir) {
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.sql'))
    .sort();
  const migrations = files.map((name) => {
    const match = FILE_PATTERN.exec(name);
    if (!match) throw new Error(`Migration file "${name}" must be named NNN_description.sql`);
    return { version: Number(match[1]), name, sql: readFileSync(join(dir, name), 'utf8') };
  });
  migrations.forEach((migration, index) => {
    if (migration.version !== index + 1) {
      throw new Error(`Migrations must be contiguous from 001: found a gap before ${migration.name}`);
    }
  });
  return migrations;
}

/** @param {import('./driver.js').Db} db */
export function schemaVersion(db) {
  return db.prepare('PRAGMA user_version').get().user_version;
}

/** Number of the last migration shipped with the code. */
export function latestMigrationVersion(dir = DEFAULT_DIR) {
  return readMigrations(dir).length;
}

/** True when the database is behind the shipped migrations. */
export function hasPendingMigrations(db, { dir = DEFAULT_DIR } = {}) {
  return schemaVersion(db) < latestMigrationVersion(dir);
}

/**
 * Applies the pending migrations in order, each one inside its own transaction.
 * A failure rolls that migration back and throws naming the file.
 * @param {import('./driver.js').Db} db
 * @param {{ dir?: string }} [options]
 * @returns {{ from: number, to: number, applied: string[] }}
 */
export function migrate(db, { dir = DEFAULT_DIR } = {}) {
  const migrations = readMigrations(dir);
  const from = schemaVersion(db);
  if (from > migrations.length) {
    throw new Error(`The database (version ${from}) is newer than this app supports (version ${migrations.length}). Update LEARNISH.`);
  }
  const applied = [];
  for (const migration of migrations.slice(from)) {
    try {
      db.transaction(() => {
        db.exec(migration.sql);
        db.exec(`PRAGMA user_version = ${migration.version}`);
      });
    } catch (error) {
      throw new Error(`Migration ${migration.name} failed: ${error.message}`, { cause: error });
    }
    applied.push(migration.name);
  }
  return { from, to: schemaVersion(db), applied };
}
