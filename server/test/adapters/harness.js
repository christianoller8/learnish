// Builds the `makeAdapters` function that the contract suites expect, backed by SQLite in memory.
import { openWithConstructor } from '../../src/adapters/sqlite/driver.js';
import { createSqliteAdapters } from '../../src/adapters/sqlite/index.js';
import { migrate } from '../../src/adapters/sqlite/migrate.js';
import { fixtureBundle, seedFixtureContent } from '../contracts/support.js';

/** 2026-11-05 12:00 local time. */
export const START_MS = new Date(2026, 10, 5, 12, 0, 0).getTime();

const pad = (n) => String(n).padStart(2, '0');

/** Adjustable clock with the local-date `today()` of the real one. */
export function createTestClock(startMs = START_MS) {
  let current = startMs;
  return {
    now: () => current,
    today() {
      const d = new Date(current);
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    },
    set(ms) {
      current = ms;
    },
    advance(ms) {
      current += ms;
    },
  };
}

const constructors = {
  'node:sqlite': async () => (await import('node:sqlite')).DatabaseSync,
  'better-sqlite3': async () => (await import('better-sqlite3')).default,
};

/**
 * @param {'better-sqlite3'|'node:sqlite'} driverName
 * @returns {Promise<() => { adapters: any, clock: ReturnType<typeof createTestClock>, db: any, close: () => void }>}
 */
export async function sqliteMakeAdapters(driverName) {
  const Ctor = await constructors[driverName]();
  fixtureBundle(); // validate and project the fixtures once, outside any test timeout
  return function makeAdapters({ cipher } = {}) {
    const db = openWithConstructor({ driverName, Ctor, filename: ':memory:' });
    migrate(db);
    const clock = createTestClock();
    const adapters = createSqliteAdapters(db, { clock, ...(cipher ? { cipher } : {}) });
    seedFixtureContent(adapters);
    return {
      adapters,
      clock,
      db,
      close: () => db.close(),
      /** The same database seen through repositories built with another cipher (a later start of the app). */
      reopen: (options = {}) => createSqliteAdapters(db, { clock, ...options }),
      /** What is stored for the API key, as the database holds it. */
      peekSecret: () => db.prepare("SELECT value, cipher, last4 FROM app_secret WHERE name = 'anthropic_api_key'").get() ?? null,
    };
  };
}
