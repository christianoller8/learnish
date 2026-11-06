// Weekly challenges and their activity counters over SQLite (MEJORAS §2.2 table weekly_challenge, §2.3 weekActivity).

const fromRow = (row) => ({
  weekStart: row.week_start,
  slot: row.slot,
  kind: row.kind,
  target: row.target,
  params: JSON.parse(row.params_json),
  xp: row.xp,
  createdAt: row.created_at,
  completedAt: row.completed_at,
});

/**
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/challenges.js').ChallengeRepository}
 */
export function createChallengeRepository(db) {
  const count = (sql, range) => db.prepare(sql).get(range).n;

  return {
    getWeek(weekStart) {
      return db.prepare('SELECT * FROM weekly_challenge WHERE week_start = @weekStart ORDER BY slot').all({ weekStart }).map(fromRow);
    },

    createWeek(weekStart, items, at) {
      return db.transaction(() => {
        if (count('SELECT COUNT(*) AS n FROM weekly_challenge WHERE week_start = @weekStart', { weekStart }) > 0) return false;
        const insert = db.prepare(
          `INSERT INTO weekly_challenge (week_start, slot, kind, target, params_json, xp, created_at)
           VALUES (@weekStart, @slot, @kind, @target, @params, @xp, @at)`,
        );
        for (const item of items) {
          insert.run({ weekStart, slot: item.slot, kind: item.kind, target: item.target, params: JSON.stringify(item.params ?? {}), xp: item.xp, at });
        }
        return true;
      });
    },

    complete(weekStart, slot, at) {
      return db.prepare(
        'UPDATE weekly_challenge SET completed_at = @at WHERE week_start = @weekStart AND slot = @slot AND completed_at IS NULL',
      ).run({ weekStart, slot, at }).changes > 0;
    },

    listWeeks(limit) {
      return db.prepare(
        `SELECT week_start, COUNT(*) AS total, COUNT(completed_at) AS completed,
                COALESCE(SUM(CASE WHEN completed_at IS NULL THEN 0 ELSE xp END), 0) AS xp
         FROM weekly_challenge GROUP BY week_start ORDER BY week_start DESC LIMIT @limit`,
      ).all({ limit }).map((r) => ({ weekStart: r.week_start, total: r.total, completed: r.completed, xp: r.xp }));
    },

    weekActivity(fromDay, toDay) {
      const range = { fromDay, toDay };
      const byComponent = { reading: 0, 'use-of-english': 0, listening: 0 };
      let answers = 0;
      const rows = db.prepare(
        'SELECT component, COUNT(*) AS n FROM question_attempt WHERE day_key BETWEEN @fromDay AND @toDay GROUP BY component',
      ).all(range);
      for (const row of rows) {
        answers += row.n;
        if (row.component in byComponent) byComponent[row.component] = row.n;
      }
      const reviews = (kind) => count('SELECT COUNT(*) AS n FROM srs_review WHERE kind = @kind AND day_key BETWEEN @fromDay AND @toDay', { ...range, kind });
      const xpEvents = (source) => count('SELECT COUNT(*) AS n FROM xp_event WHERE source = @source AND day_key BETWEEN @fromDay AND @toDay', { ...range, source });
      return {
        answers,
        answersByComponent: byComponent,
        errorReviews: reviews('error'),
        vocabReviews: reviews('vocab'),
        writingSubmitted: count(
          "SELECT COUNT(*) AS n FROM writing_submission WHERE status = 'submitted' AND word_count > 0 AND submitted_day BETWEEN @fromDay AND @toDay",
          range,
        ),
        speakingAssessed: count('SELECT COUNT(*) AS n FROM speaking_assessment WHERE day_key BETWEEN @fromDay AND @toDay', range),
        mockPapers: xpEvents('mock_paper'),
        minitestsPassed: xpEvents('minitest_pass'),
      };
    },
  };
}
