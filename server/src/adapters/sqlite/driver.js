// SQLite driver with a common interface over better-sqlite3 and node:sqlite (ARCHITECTURE §2.5).

/**
 * @typedef {{
 *  driverName: 'better-sqlite3' | 'node:sqlite',
 *  exec(sql: string): void,
 *  prepare(sql: string): { run(params?: object): {changes: number, lastInsertRowid: number}, get(params?: object): object|undefined, all(params?: object): object[] },
 *  transaction<T>(fn: () => T): T,
 *  close(): void
 * }} Db
 */

const DRIVERS = ['better-sqlite3', 'node:sqlite'];

// `secure_delete` makes SQLite overwrite deleted content with zeros, so a removed API key does not linger in free pages (R16).
const WAL_PRAGMA = 'journal_mode = WAL';
const PRAGMAS = ['foreign_keys = ON', 'busy_timeout = 5000', 'synchronous = NORMAL', 'secure_delete = ON'];

const defaultLoaders = {
  'better-sqlite3': async () => {
    const mod = await import('better-sqlite3');
    return mod.default ?? mod;
  },
  'node:sqlite': async () => (await import('node:sqlite')).DatabaseSync,
};

/** undefined -> null, booleans -> 0/1 (node:sqlite rejects booleans), everything else untouched. */
function normalizeValue(value) {
  if (value === undefined) return null;
  if (value === true) return 1;
  if (value === false) return 0;
  return value;
}

function normalizeParams(params) {
  if (params === undefined || params === null) return undefined;
  const out = {};
  for (const [key, value] of Object.entries(params)) out[key] = normalizeValue(value);
  return out;
}

/** node:sqlite rows have a null prototype; copy them to plain objects. */
const plain = (row) => (row === undefined || row === null ? undefined : { ...row });

function wrap(raw, driverName) {
  const statements = new Map();
  let depth = 0;
  let closed = false;

  const prepare = (sql) => {
    let statement = statements.get(sql);
    if (statement) return statement;
    const native = raw.prepare(sql);
    const call = (method, params) => {
      const normalized = normalizeParams(params);
      return normalized === undefined ? native[method]() : native[method](normalized);
    };
    statement = {
      run(params) {
        const result = call('run', params);
        return { changes: Number(result.changes), lastInsertRowid: Number(result.lastInsertRowid) };
      },
      get: (params) => plain(call('get', params)),
      all: (params) => call('all', params).map(plain),
    };
    statements.set(sql, statement);
    return statement;
  };

  return {
    driverName,
    exec: (sql) => {
      raw.exec(sql);
    },
    prepare,
    transaction(fn) {
      const savepoint = depth === 0 ? null : `sp_${depth}`;
      raw.exec(savepoint ? `SAVEPOINT ${savepoint}` : 'BEGIN IMMEDIATE');
      depth += 1;
      let result;
      try {
        result = fn();
        if (result && typeof result.then === 'function') {
          result.catch(() => {});
          throw new TypeError('db.transaction() needs a synchronous function; the transaction was rolled back');
        }
      } catch (error) {
        depth -= 1;
        raw.exec(savepoint ? `ROLLBACK TO ${savepoint}; RELEASE ${savepoint}` : 'ROLLBACK');
        throw error;
      }
      depth -= 1;
      raw.exec(savepoint ? `RELEASE ${savepoint}` : 'COMMIT');
      return result;
    },
    close() {
      if (closed) return;
      closed = true;
      statements.clear();
      raw.close();
    },
  };
}

/**
 * Synchronous variant for callers that already hold the driver constructor (tests, tooling).
 * @param {{ driverName: 'better-sqlite3'|'node:sqlite', Ctor: Function, filename: string, wal?: boolean }} options
 * @returns {Db}
 */
export function openWithConstructor({ driverName, Ctor, filename, wal = true }) {
  const raw = new Ctor(filename);
  try {
    for (const pragma of wal ? [WAL_PRAGMA, ...PRAGMAS] : PRAGMAS) raw.exec(`PRAGMA ${pragma}`);
  } catch (error) {
    // A file that is not a database fails here: do not leave its handle open (Windows would then refuse to delete it).
    raw.close();
    throw error;
  }
  return wrap(raw, driverName);
}

async function open(name, filename, loaders, wal) {
  return openWithConstructor({ driverName: name, Ctor: await loaders[name](), filename, wal });
}

/**
 * Opens a SQLite database with the PRAGMAs of ARCHITECTURE §2.5.
 * `driver` is `auto` (better-sqlite3, falling back to node:sqlite), `better-sqlite3` or `node:sqlite`.
 * `wal: false` skips the switch to WAL (it rewrites the file header), for files that are only inspected, like backups.
 * @param {{ filename: string, wal?: boolean, driver?: string, loaders?: Partial<Record<'better-sqlite3'|'node:sqlite', () => Promise<Function>>> }} options
 * @returns {Promise<Db>}
 */
export async function openDatabase({ filename, wal = true, driver = process.env.LEARNISH_SQLITE_DRIVER ?? 'auto', loaders = {} }) {
  const available = { ...defaultLoaders, ...loaders };
  if (driver !== 'auto' && !DRIVERS.includes(driver)) {
    throw new Error(`Unknown SQLite driver "${driver}"; expected auto, ${DRIVERS.join(' or ')}`);
  }
  if (driver !== 'auto') return open(driver, filename, available, wal);
  try {
    return await open('better-sqlite3', filename, available, wal);
  } catch {
    return open('node:sqlite', filename, available, wal);
  }
}
