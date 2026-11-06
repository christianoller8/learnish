// Shared helper: which SQLite drivers the adapter tests should run against.
// LEARNISH_SQLITE_DRIVER restricts the list to one driver (ARCHITECTURE §2.5, WORKPLAN §7 acceptance).

async function canLoad(name) {
  try {
    if (name === 'better-sqlite3') {
      const mod = await import('better-sqlite3');
      const Ctor = mod.default ?? mod;
      new Ctor(':memory:').close();
    } else {
      await import('node:sqlite');
    }
    return true;
  } catch {
    return false;
  }
}

/** @returns {Promise<Array<'better-sqlite3'|'node:sqlite'>>} */
export async function availableDrivers() {
  const forced = process.env.LEARNISH_SQLITE_DRIVER;
  const wanted = forced && forced !== 'auto' ? [forced] : ['node:sqlite', 'better-sqlite3'];
  const found = [];
  for (const name of wanted) if (await canLoad(name)) found.push(name);
  return found;
}
