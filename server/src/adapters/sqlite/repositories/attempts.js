// AttemptRepository over SQLite: practice sessions, question attempts and the queries built on first attempts.
import { TASK_INFO, TASK_TYPES } from '../../../content-schema/index.js';

/** Objective practice target types, in plan order (rue.p1…p7, listening.p1…p4). */
const PRACTICE_TYPES = TASK_TYPES.filter((type) => type !== 'drill' && ['rue', 'listening'].includes(TASK_INFO[type].paper));

const COMPLETED = 's.finished_at IS NOT NULL AND s.question_count > 0 AND s.answered_count = s.question_count';

const sessionFromRow = (row) => ({
  id: row.id,
  taskId: row.task_id,
  mode: row.mode,
  examSessionId: row.exam_session_id,
  questionCount: row.question_count,
  answeredCount: row.answered_count,
  score: row.score,
  maxScore: row.max_score,
  startedAt: row.started_at,
  finishedAt: row.finished_at,
});

const attemptFromRow = (row) => ({
  id: row.id,
  questionId: row.question_id,
  sessionId: row.session_id,
  taskId: row.task_id,
  taskType: row.task_type,
  component: row.component,
  mode: row.mode,
  response: JSON.parse(row.response_json),
  score: row.score,
  maxScore: row.max_score,
  isCorrect: row.is_correct === 1,
  isFirstAttempt: row.is_first_attempt === 1,
  acceptedByUser: row.accepted_by_user === 1,
  answeredAt: row.answered_at,
  dayKey: row.day_key,
});

/**
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/attempts.js').AttemptRepository}
 */
export function createAttemptRepository(db) {
  return {
    createSession(s) {
      return db.prepare(
        `INSERT INTO practice_session (task_id, mode, exam_session_id, question_count, started_at)
         VALUES (@taskId, @mode, @examSessionId, @questionCount, @startedAt)`,
      ).run({ taskId: s.taskId, mode: s.mode, examSessionId: s.examSessionId ?? null, questionCount: s.questionCount, startedAt: s.startedAt }).lastInsertRowid;
    },

    latestReviewSession() {
      const row = db.prepare("SELECT * FROM practice_session WHERE mode = 'review' ORDER BY id DESC LIMIT 1").get();
      return row ? sessionFromRow(row) : null;
    },

    getSession(id) {
      const row = db.prepare('SELECT * FROM practice_session WHERE id = @id').get({ id });
      return row ? sessionFromRow(row) : null;
    },

    finishSession(id, s) {
      db.prepare(
        'UPDATE practice_session SET finished_at = @finishedAt, score = @score, max_score = @maxScore, answered_count = @answeredCount WHERE id = @id',
      ).run({ id, finishedAt: s.finishedAt, score: s.score, maxScore: s.maxScore, answeredCount: s.answeredCount });
    },

    hasAnyAttempt(questionId) {
      return db.prepare('SELECT 1 AS found FROM question_attempt WHERE question_id = @questionId LIMIT 1').get({ questionId }) !== undefined;
    },

    getSessionAttempt(sessionId, questionId) {
      const row = db.prepare('SELECT * FROM question_attempt WHERE session_id = @sessionId AND question_id = @questionId').get({ sessionId, questionId });
      return row ? attemptFromRow(row) : null;
    },

    insertAttempt(a) {
      return db.prepare(
        `INSERT INTO question_attempt (session_id, question_id, task_id, task_type, component, mode, response_json, score, max_score,
           is_correct, is_first_attempt, answered_at, day_key)
         VALUES (@sessionId, @questionId, @taskId, @taskType, @component, @mode, @response, @score, @maxScore,
           @isCorrect, @isFirstAttempt, @answeredAt, @dayKey)`,
      ).run({
        sessionId: a.sessionId, questionId: a.questionId, taskId: a.taskId, taskType: a.taskType, component: a.component, mode: a.mode,
        response: JSON.stringify(a.response), score: a.score, maxScore: a.maxScore, isCorrect: a.isCorrect, isFirstAttempt: a.isFirstAttempt,
        answeredAt: a.answeredAt, dayKey: a.dayKey,
      }).lastInsertRowid;
    },

    getAttempt(id) {
      const row = db.prepare('SELECT * FROM question_attempt WHERE id = @id').get({ id });
      return row ? attemptFromRow(row) : null;
    },

    listSessionAttempts(sessionId) {
      return db.prepare('SELECT * FROM question_attempt WHERE session_id = @sessionId ORDER BY id').all({ sessionId }).map(attemptFromRow);
    },

    acceptAttempt(id, score) {
      db.prepare('UPDATE question_attempt SET accepted_by_user = 1, is_correct = 1, score = @score WHERE id = @id').run({ id, score });
    },

    addUserAcceptedAnswer(questionId, answerNorm, at) {
      db.prepare('INSERT INTO user_accepted_answer (question_id, answer_norm, created_at) VALUES (@questionId, @answerNorm, @at) ON CONFLICT(question_id, answer_norm) DO NOTHING').run({ questionId, answerNorm, at });
    },

    listUserAcceptedAnswers(questionId) {
      return db.prepare('SELECT answer_norm FROM user_accepted_answer WHERE question_id = @questionId ORDER BY created_at, answer_norm').all({ questionId }).map((r) => r.answer_norm);
    },

    aggregateFirstAttempts({ by, sinceDay }) {
      const column = by === 'type' ? 'task_type' : 'component';
      const rows = db.prepare(
        `SELECT ${column} AS key, SUM(score) AS score, SUM(max_score) AS maxScore, COUNT(*) AS count,
           SUM(CASE WHEN score = max_score THEN 1 ELSE 0 END) AS fullCount
         FROM question_attempt WHERE is_first_attempt = 1 ${sinceDay ? 'AND day_key >= @sinceDay' : ''}
         GROUP BY ${column} ORDER BY ${column}`,
      ).all(sinceDay ? { sinceDay } : undefined);
      return rows.map((r) => ({ key: r.key, score: r.score, maxScore: r.maxScore, count: r.count, fullCount: r.fullCount }));
    },

    recentFirstAttempts(limit) {
      return db.prepare('SELECT question_id, is_correct, answered_at FROM question_attempt WHERE is_first_attempt = 1 ORDER BY answered_at DESC, id DESC LIMIT @limit')
        .all({ limit })
        .map((r) => ({ questionId: r.question_id, isCorrect: r.is_correct === 1, answeredAt: r.answered_at }));
    },

    listFirstAttempts({ component, sinceDay, limit }) {
      const where = ['a.is_first_attempt = 1'];
      const params = { limit };
      if (component) {
        where.push('a.component = @component');
        params.component = component;
      }
      if (sinceDay) {
        where.push('a.day_key >= @sinceDay');
        params.sinceDay = sinceDay;
      }
      const rows = db.prepare(
        `SELECT a.id, a.question_id, a.task_id, t.title AS task_title, q.n AS question_n, a.component, a.score, a.max_score, a.answered_at, a.day_key
         FROM question_attempt a
         LEFT JOIN content_task t ON t.id = a.task_id
         LEFT JOIN content_question q ON q.id = a.question_id
         WHERE ${where.join(' AND ')} ORDER BY a.answered_at DESC, a.id DESC LIMIT @limit`,
      ).all(params);
      return rows.reverse().map((r) => ({
        attemptId: r.id,
        questionId: r.question_id,
        taskId: r.task_id,
        taskTitle: r.task_title ?? null,
        n: r.question_n ?? (Number(r.question_id.split('.').pop()) || 0),
        component: r.component,
        isCorrect: r.score === r.max_score,
        partial: r.score > 0 && r.score < r.max_score,
        answeredAt: r.answered_at,
        dayKey: r.day_key,
      }));
    },

    firstAttemptsByWeek({ sinceDay } = {}) {
      const monday = "date(day_key, '-' || ((CAST(strftime('%w', day_key) AS INTEGER) + 6) % 7) || ' days')";
      return db.prepare(
        `SELECT ${monday} AS week_start, component, SUM(score) AS score, SUM(max_score) AS max_score, COUNT(*) AS count
         FROM question_attempt WHERE is_first_attempt = 1 ${sinceDay ? 'AND day_key >= @sinceDay' : ''}
         GROUP BY week_start, component ORDER BY week_start, component`,
      ).all(sinceDay ? { sinceDay } : undefined).map((r) => ({ weekStart: r.week_start, component: r.component, score: r.score, maxScore: r.max_score, count: r.count }));
    },

    countFirstAttempts({ type, fullOnly } = {}) {
      const where = ['is_first_attempt = 1'];
      const params = {};
      if (type) {
        where.push('task_type = @type');
        params.type = type;
      }
      if (fullOnly) where.push('score = max_score');
      return db.prepare(`SELECT COUNT(*) AS n FROM question_attempt WHERE ${where.join(' AND ')}`).get(params).n;
    },

    taskProgress(taskIds) {
      if (taskIds.length === 0) return [];
      const sessions = db.prepare(
        "SELECT * FROM practice_session s WHERE s.mode <> 'review' AND s.task_id IN (SELECT value FROM json_each(@ids)) ORDER BY s.id",
      ).all({ ids: JSON.stringify(taskIds) });
      return taskIds.map((taskId) => {
        const own = sessions.filter((s) => s.task_id === taskId);
        const completed = own.filter((s) => s.finished_at !== null && s.question_count > 0 && s.answered_count === s.question_count);
        let best = null;
        for (const s of completed) {
          if (s.max_score > 0 && (best === null || s.score / s.max_score > best.score / best.max_score)) best = s;
        }
        return {
          taskId,
          sessions: own.length,
          completedSessions: completed.length,
          bestScore: best ? best.score : null,
          bestMax: best ? best.max_score : null,
          lastAt: own.length ? Math.max(...own.map((s) => s.finished_at ?? s.started_at)) : null,
          firstCompletedAt: completed.length ? Math.min(...completed.map((s) => s.finished_at)) : null,
        };
      });
    },

    recentTypeAccuracy(type, limit) {
      const row = db.prepare(
        `SELECT COALESCE(SUM(score), 0) AS score, COALESCE(SUM(max_score), 0) AS maxScore, COUNT(*) AS count FROM
           (SELECT score, max_score FROM question_attempt WHERE is_first_attempt = 1 AND task_type = @type ORDER BY answered_at DESC, id DESC LIMIT @limit)`,
      ).get({ type, limit });
      return { score: row.score, maxScore: row.maxScore, count: row.count };
    },

    practiceTypeStats() {
      const accuracy = new Map(db.prepare(
        `SELECT task_type, SUM(score) AS score, SUM(max_score) AS maxScore, COUNT(*) AS count FROM question_attempt WHERE is_first_attempt = 1 GROUP BY task_type`,
      ).all().map((r) => [r.task_type, r]));
      const lastDay = new Map(db.prepare('SELECT task_type, MAX(day_key) AS lastDay FROM question_attempt GROUP BY task_type').all().map((r) => [r.task_type, r.lastDay]));
      const tasks = new Map(db.prepare(
        `SELECT type, COUNT(*) AS total,
           SUM(CASE WHEN EXISTS (SELECT 1 FROM practice_session s WHERE s.task_id = content_task.id AND s.mode <> 'review') THEN 0 ELSE 1 END) AS unseen
         FROM content_task WHERE pool = 'practice' GROUP BY type`,
      ).all().map((r) => [r.type, r]));
      return PRACTICE_TYPES.map((type) => ({
        type,
        score: accuracy.get(type)?.score ?? 0,
        maxScore: accuracy.get(type)?.maxScore ?? 0,
        count: accuracy.get(type)?.count ?? 0,
        unseenTasks: tasks.get(type)?.unseen ?? 0,
        totalTasks: tasks.get(type)?.total ?? 0,
        lastDay: lastDay.get(type) ?? null,
      }));
    },

    nextPracticeTask(type) {
      const row = db.prepare(
        `SELECT t.id FROM content_task t
         LEFT JOIN (SELECT task_id, MAX(started_at) AS last FROM practice_session WHERE mode <> 'review' GROUP BY task_id) s ON s.task_id = t.id
         WHERE t.type = @type AND t.pool = 'practice'
         ORDER BY (s.last IS NOT NULL), s.last, t.sort_order, t.rowid LIMIT 1`,
      ).get({ type });
      return row?.id ?? null;
    },

    completedTaskTypes(paper) {
      return db.prepare(
        `SELECT DISTINCT t.type FROM practice_session s JOIN content_task t ON t.id = s.task_id
         WHERE t.paper = @paper AND t.type <> 'drill' AND ${COMPLETED} ORDER BY t.type`,
      ).all({ paper }).map((r) => r.type);
    },

    countPassedMinitests(threshold) {
      return db.prepare(
        `SELECT COUNT(*) AS n FROM (
           SELECT s.task_id FROM practice_session s WHERE s.mode = 'minitest' AND s.max_score > 0 AND ${COMPLETED}
           GROUP BY s.task_id HAVING MAX(s.score * 1.0 / s.max_score) >= @threshold - 0.000000001)`,
      ).get({ threshold }).n;
    },

    topWrongTags({ sinceDay, limit }) {
      return db.prepare(
        `SELECT j.value AS tag, COUNT(*) AS count
         FROM question_attempt a JOIN content_question q ON q.id = a.question_id, json_each(q.tags_json) j
         WHERE a.is_first_attempt = 1 AND a.score < a.max_score AND a.day_key >= @sinceDay
         GROUP BY j.value ORDER BY count DESC, tag LIMIT @limit`,
      ).all({ sinceDay, limit });
    },
  };
}
