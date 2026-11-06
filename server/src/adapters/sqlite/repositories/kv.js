/**
 * AppKvRepository over SQLite.
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/kv.js').AppKvRepository}
 */
export function createKvRepository(db) {
  return {
    get(key) {
      return db.prepare('SELECT value FROM app_kv WHERE key = @key').get({ key })?.value ?? null;
    },
    set(key, value) {
      db.prepare('INSERT INTO app_kv (key, value) VALUES (@key, @value) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run({ key, value });
    },
  };
}

/**
 * UnitOfWork over SQLite: nested transactions are savepoints.
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/unit-of-work.js').UnitOfWork}
 */
export function createUnitOfWork(db) {
  return { transaction: (fn) => db.transaction(fn) };
}
