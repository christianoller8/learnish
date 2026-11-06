// Streak protectors over SQLite (MEJORAS §2.2 table streak_freeze).

/**
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/streak-freezes.js').StreakFreezeRepository}
 */
export function createStreakFreezeRepository(db) {
  const days = (kind) => db.prepare('SELECT day_key FROM streak_freeze WHERE kind = @kind ORDER BY day_key').all({ kind }).map((r) => r.day_key);
  const insert = (kind, day, at) => db.prepare('INSERT OR IGNORE INTO streak_freeze (kind, day_key, created_at) VALUES (@kind, @day, @at)').run({ kind, day, at }).changes;

  return {
    listEarnedDays: () => days('earned'),
    listUsedDays: () => days('used'),
    balance() {
      const row = db.prepare("SELECT COALESCE(SUM(CASE kind WHEN 'earned' THEN 1 ELSE -1 END), 0) AS n FROM streak_freeze").get();
      return Math.max(0, row.n);
    },
    earn: (day, at) => insert('earned', day, at) > 0,
    use(daysToUse, at) {
      return db.transaction(() => daysToUse.reduce((total, day) => total + insert('used', day, at), 0));
    },
  };
}
