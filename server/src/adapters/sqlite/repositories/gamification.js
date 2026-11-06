// Study days, XP events and badges over SQLite.

const studyDayFromRow = (row) => ({
  day: row.day_key,
  xp: row.xp,
  firstScore: row.first_score,
  firstMax: row.first_max,
  reviewCount: row.review_count,
  activityCount: row.activity_count,
  tasksCompleted: row.tasks_completed,
  vocabReviews: row.vocab_reviews,
  minutes: row.minutes,
  goalMet: row.goal_met === 1,
  legacy: row.legacy === 1,
});

/**
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/study-days.js').StudyDayRepository}
 */
export function createStudyDayRepository(db) {
  const isStudied = (day) => db.prepare('SELECT 1 AS found FROM study_day WHERE day_key = @day AND (xp > 0 OR legacy = 1)').get({ day }) !== undefined;
  return {
    addToDay(day, delta) {
      db.prepare(
        `INSERT INTO study_day (day_key, xp, first_score, first_max, review_count, activity_count, tasks_completed, vocab_reviews, minutes)
         VALUES (@day, @xp, @firstScore, @firstMax, @reviews, @activities, @tasksCompleted, @vocabReviews, @minutes)
         ON CONFLICT(day_key) DO UPDATE SET
           xp = xp + excluded.xp, first_score = first_score + excluded.first_score, first_max = first_max + excluded.first_max,
           review_count = review_count + excluded.review_count, activity_count = activity_count + excluded.activity_count,
           tasks_completed = tasks_completed + excluded.tasks_completed, vocab_reviews = vocab_reviews + excluded.vocab_reviews,
           minutes = minutes + excluded.minutes`,
      ).run({
        day,
        xp: delta.xp ?? 0,
        firstScore: delta.firstScore ?? 0,
        firstMax: delta.firstMax ?? 0,
        reviews: delta.reviews ?? 0,
        activities: delta.activities ?? 0,
        tasksCompleted: delta.tasksCompleted ?? 0,
        vocabReviews: delta.vocabReviews ?? 0,
        minutes: delta.minutes ?? 0,
      });
    },
    get(day) {
      const row = db.prepare('SELECT * FROM study_day WHERE day_key = @day').get({ day });
      return row ? studyDayFromRow(row) : null;
    },
    listRange(fromDay, toDay) {
      return db.prepare('SELECT * FROM study_day WHERE day_key >= @fromDay AND day_key <= @toDay ORDER BY day_key').all({ fromDay, toDay }).map(studyDayFromRow);
    },
    listStudiedDays() {
      return db.prepare('SELECT day_key FROM study_day WHERE xp > 0 OR legacy = 1 ORDER BY day_key').all().map((r) => r.day_key);
    },
    setGoalMet(day) {
      const result = db.prepare(
        `INSERT INTO study_day (day_key, goal_met) VALUES (@day, 1)
         ON CONFLICT(day_key) DO UPDATE SET goal_met = 1 WHERE goal_met = 0`,
      ).run({ day });
      return result.changes > 0;
    },
    countGoalMetDays() {
      return db.prepare('SELECT COUNT(*) AS n FROM study_day WHERE goal_met = 1').get().n;
    },
    markLegacyDays(days) {
      let added = 0;
      for (const day of new Set(days)) {
        if (!isStudied(day)) added += 1;
        db.prepare('INSERT INTO study_day (day_key, legacy) VALUES (@day, 1) ON CONFLICT(day_key) DO UPDATE SET legacy = 1').run({ day });
      }
      return added;
    },
  };
}

/**
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/xp.js').XpRepository}
 */
export function createXpRepository(db) {
  return {
    insert(e) {
      return db.prepare(
        // ON CONFLICT (not OR IGNORE) so that only a repeated idempotency key is skipped, never a CHECK violation.
        `INSERT INTO xp_event (occurred_at, day_key, source, amount, ref_type, ref_id, idempotency_key)
         VALUES (@occurredAt, @dayKey, @source, @amount, @refType, @refId, @idempotencyKey)
         ON CONFLICT(idempotency_key) DO NOTHING`,
      ).run({
        occurredAt: e.occurredAt, dayKey: e.dayKey, source: e.source, amount: e.amount,
        refType: e.refType ?? null, refId: e.refId ?? null, idempotencyKey: e.idempotencyKey ?? null,
      }).changes > 0;
    },
    total() {
      return db.prepare('SELECT COALESCE(SUM(amount), 0) AS n FROM xp_event').get().n;
    },
    totalForDay(day) {
      return db.prepare('SELECT COALESCE(SUM(amount), 0) AS n FROM xp_event WHERE day_key = @day').get({ day }).n;
    },
    listRecent(limit) {
      return db.prepare('SELECT * FROM xp_event ORDER BY occurred_at DESC, id DESC LIMIT @limit').all({ limit }).map((r) => ({
        id: r.id, source: r.source, amount: r.amount, refType: r.ref_type, refId: r.ref_id, idempotencyKey: r.idempotency_key,
        occurredAt: r.occurred_at, dayKey: r.day_key,
      }));
    },
  };
}

/**
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/badges.js').BadgeRepository}
 */
export function createBadgeRepository(db) {
  return {
    listUnlocked() {
      return db.prepare('SELECT badge_id, unlocked_at FROM badge_unlock ORDER BY unlocked_at, badge_id').all().map((r) => ({ badgeId: r.badge_id, unlockedAt: r.unlocked_at }));
    },
    unlock(badgeId, at, context) {
      return db.prepare('INSERT INTO badge_unlock (badge_id, unlocked_at, context_json) VALUES (@badgeId, @at, @context) ON CONFLICT(badge_id) DO NOTHING')
        .run({ badgeId, at, context: JSON.stringify(context ?? {}) }).changes > 0;
    },
  };
}
