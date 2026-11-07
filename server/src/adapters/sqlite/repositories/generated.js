// AI-generated exercises over SQLite (MEJORAS §2.2 tables generated_task, generated_question; R18).

const json = (value) => JSON.stringify(value ?? null);
const SEQUENCE_KEY = 'generated_seq';

const taskFromRow = (row, questionIds) => ({
  id: row.id,
  type: row.type,
  paper: 'rue',
  part: Number(row.type.split('.p')[1]),
  pool: 'generated',
  title: row.title,
  difficulty: row.difficulty,
  tags: JSON.parse(row.tags_json),
  topicId: null,
  publicPayload: JSON.parse(row.public_json),
  privatePayload: {},
  questionIds,
  sortOrder: 0,
  status: row.status,
  topic: row.topic,
  model: row.model,
  warnings: JSON.parse(row.warnings_json),
  flagNote: row.flag_note,
  createdAt: row.created_at,
  flaggedAt: row.flagged_at,
});

const questionFromRow = (row) => ({
  id: row.id,
  taskId: row.task_id,
  n: row.n,
  component: row.component,
  format: row.format,
  marks: row.marks,
  key: JSON.parse(row.key_json),
  explanationEs: row.explanation_es,
  tags: JSON.parse(row.tags_json),
  reviewMode: row.review_mode,
  context: row.context_json === null ? null : JSON.parse(row.context_json),
  evidence: row.evidence,
});

/**
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/generated.js').GeneratedRepository}
 */
export function createGeneratedRepository(db) {
  const questionIds = (taskId) => db.prepare('SELECT id FROM generated_question WHERE task_id = @taskId ORDER BY n').all({ taskId }).map((r) => r.id);
  const getTask = (id) => {
    const row = db.prepare('SELECT * FROM generated_task WHERE id = @id').get({ id });
    return row ? taskFromRow(row, questionIds(id)) : null;
  };

  return {
    nextSequence() {
      return Number(db.prepare(
        `INSERT INTO app_kv (key, value) VALUES (@key, '1')
         ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT)
         RETURNING value`,
      ).get({ key: SEQUENCE_KEY }).value);
    },

    insert(task, questions) {
      db.transaction(() => {
        db.prepare(
          `INSERT INTO generated_task (id, type, title, difficulty, tags_json, topic, source_json, public_json, warnings_json, model, created_at)
           VALUES (@id, @type, @title, @difficulty, @tags, @topic, @source, @public, @warnings, @model, @createdAt)`,
        ).run({
          id: task.id, type: task.type, title: task.title, difficulty: task.difficulty, tags: json(task.tags ?? []), topic: task.topic ?? null,
          source: json(task.source), public: json(task.publicPayload), warnings: json(task.warnings ?? []), model: task.model, createdAt: task.createdAt,
        });
        const insertQuestion = db.prepare(
          `INSERT INTO generated_question (id, task_id, n, component, format, marks, key_json, explanation_es, evidence, tags_json, review_mode, context_json)
           VALUES (@id, @taskId, @n, @component, @format, @marks, @key, @explanationEs, @evidence, @tags, @reviewMode, @context)`,
        );
        const seen = new Set();
        for (const q of questions) {
          if (seen.has(q.n)) throw new Error(`UNIQUE constraint failed: duplicate question number ${q.n}`);
          seen.add(q.n);
          insertQuestion.run({
            id: q.id, taskId: q.taskId, n: q.n, component: q.component, format: q.format, marks: q.marks, key: json(q.key),
            explanationEs: q.explanationEs, evidence: q.evidence ?? null, tags: json(q.tags ?? []), reviewMode: q.reviewMode,
            context: q.context == null ? null : json(q.context),
          });
        }
      });
    },

    getTask,

    list(filter = {}) {
      const where = [];
      const params = {};
      for (const field of ['type', 'status']) {
        if (filter[field] !== undefined) {
          where.push(`${field} = @${field}`);
          params[field] = filter[field];
        }
      }
      const rows = db.prepare(`SELECT * FROM generated_task ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC, rowid DESC`).all(params);
      return rows.map((row) => taskFromRow(row, questionIds(row.id)));
    },

    getQuestion(id) {
      const row = db.prepare('SELECT * FROM generated_question WHERE id = @id').get({ id });
      return row ? questionFromRow(row) : null;
    },

    listQuestions(taskId) {
      return db.prepare('SELECT * FROM generated_question WHERE task_id = @taskId ORDER BY n').all({ taskId }).map(questionFromRow);
    },

    setStatus(id, status, note, at) {
      const flagged = status === 'flagged';
      const result = db.prepare(
        'UPDATE generated_task SET status = @status, flag_note = @note, flagged_at = @flaggedAt WHERE id = @id',
      ).run({ id, status, note: flagged ? (note ?? null) : null, flaggedAt: flagged ? at : null });
      return result.changes > 0 ? getTask(id) : null;
    },

    remove(id) {
      return db.prepare('DELETE FROM generated_task WHERE id = @id').run({ id }).changes > 0;
    },
  };
}
