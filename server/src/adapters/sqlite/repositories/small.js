// Theory progress, content flags and stored daily plans over SQLite.

/**
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/theory-progress.js').TheoryProgressRepository}
 */
export function createTheoryProgressRepository(db) {
  return {
    markRead(topicId, at) {
      return db.prepare('INSERT INTO theory_progress (topic_id, read_at) VALUES (@topicId, @at) ON CONFLICT(topic_id) DO NOTHING').run({ topicId, at }).changes > 0;
    },
    listRead() {
      return db.prepare('SELECT topic_id, read_at FROM theory_progress ORDER BY read_at, topic_id').all().map((r) => ({ topicId: r.topic_id, readAt: r.read_at }));
    },
  };
}

/**
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/flags.js').FlagRepository}
 */
export function createFlagRepository(db) {
  return {
    create(f) {
      return db.prepare(
        'INSERT INTO content_flag (task_id, question_id, response, note, created_at) VALUES (@taskId, @questionId, @response, @note, @at)',
      ).run({ taskId: f.taskId, questionId: f.questionId ?? null, response: f.response ?? null, note: f.note ?? '', at: f.at }).lastInsertRowid;
    },
    list(limit) {
      return db.prepare('SELECT * FROM content_flag ORDER BY created_at DESC, id DESC LIMIT @limit').all({ limit }).map((r) => ({
        id: r.id, taskId: r.task_id, questionId: r.question_id, response: r.response, note: r.note, createdAt: r.created_at,
      }));
    },
  };
}

/**
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/plans.js').PlanRepository}
 */
export function createPlanRepository(db) {
  return {
    get(day) {
      const row = db.prepare('SELECT * FROM daily_plan WHERE day_key = @day').get({ day });
      return row ? { day: row.day_key, generatedAt: row.generated_at, plan: JSON.parse(row.plan_json) } : null;
    },
    save(plan) {
      db.prepare(
        `INSERT INTO daily_plan (day_key, generated_at, plan_json) VALUES (@day, @generatedAt, @plan)
         ON CONFLICT(day_key) DO UPDATE SET generated_at = excluded.generated_at, plan_json = excluded.plan_json`,
      ).run({ day: plan.day, generatedAt: plan.generatedAt, plan: JSON.stringify(plan.plan) });
    },
  };
}
