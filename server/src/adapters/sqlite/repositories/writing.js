// WritingRepository over SQLite: drafts, submissions and AI requests.
import { countWords } from '../../../domain/text.js';
import { DomainError as DefaultDomainError } from '../../errors.js';

/** Patch field -> column (JSON fields are handled apart). */
const PLAIN_PATCH = {
  genre: 'genre',
  examSessionId: 'exam_session_id',
  status: 'status',
  text: 'text',
  wordCount: 'word_count',
  isFirstSubmission: 'is_first_submission',
  selfTotal: 'self_total',
  aiStatus: 'ai_status',
  aiModel: 'ai_model',
  aiErrorCode: 'ai_error_code',
  updatedAt: 'updated_at',
  submittedAt: 'submitted_at',
  submittedDay: 'submitted_day',
};
const JSON_PATCH = { selfScores: 'self_scores_json', aiFeedback: 'ai_feedback_json' };

const parse = (text) => (text === null ? null : JSON.parse(text));

const submissionFromRow = (row) => ({
  id: row.id,
  taskId: row.task_id,
  genre: row.genre,
  examSessionId: row.exam_session_id,
  status: row.status,
  text: row.text,
  wordCount: row.word_count,
  version: row.version,
  isFirstSubmission: row.is_first_submission === 1,
  selfScores: parse(row.self_scores_json),
  selfTotal: row.self_total,
  aiStatus: row.ai_status,
  aiFeedback: parse(row.ai_feedback_json),
  aiModel: row.ai_model,
  aiErrorCode: row.ai_error_code,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  submittedAt: row.submitted_at,
  submittedDay: row.submitted_day,
});

/**
 * @param {import('../driver.js').Db} db
 * @param {{ clock: import('../../../ports/clock.js').Clock, DomainError?: typeof DefaultDomainError }} options
 * @returns {import('../../../ports/writing.js').WritingRepository}
 */
export function createWritingRepository(db, { clock, DomainError = DefaultDomainError }) {
  const row = (id) => db.prepare('SELECT * FROM writing_submission WHERE id = @id').get({ id });
  const SUBMITTED = "status = 'submitted'";
  // Real work only: a mock paper left blank is stored as submitted with no words and counts for nothing.
  const WRITTEN = `${SUBMITTED} AND word_count > 0`;
  return {
    create(s) {
      const text = s.text ?? '';
      const id = db.prepare(
        `INSERT INTO writing_submission (task_id, genre, exam_session_id, status, text, word_count, created_at, updated_at)
         VALUES (@taskId, @genre, @examSessionId, @status, @text, @wordCount, @createdAt, @createdAt)`,
      ).run({
        taskId: s.taskId, genre: s.genre, examSessionId: s.examSessionId ?? null, status: s.status, text, wordCount: countWords(text), createdAt: s.createdAt,
      }).lastInsertRowid;
      return submissionFromRow(row(id));
    },

    get(id) {
      const r = row(id);
      return r ? submissionFromRow(r) : null;
    },

    findDraft(taskId, examSessionId) {
      const r = db.prepare(
        "SELECT * FROM writing_submission WHERE task_id = @taskId AND status = 'draft' AND exam_session_id IS @examSessionId ORDER BY id DESC LIMIT 1",
      ).get({ taskId, examSessionId: examSessionId ?? null });
      return r ? submissionFromRow(r) : null;
    },

    update(id, patch, expectedVersion) {
      const current = row(id);
      if (!current) throw new DomainError('NOT_FOUND', 'No se encuentra esa redacción.');
      if (expectedVersion !== undefined && expectedVersion !== current.version) {
        throw new DomainError('STALE_DRAFT', 'El borrador ha cambiado en otra pestaña. Recarga para ver la última versión.', { version: current.version });
      }
      const sets = ['version = version + 1'];
      const params = { id };
      const values = { ...patch };
      if (values.text !== undefined && values.wordCount === undefined) values.wordCount = countWords(values.text);
      if (values.updatedAt === undefined) values.updatedAt = clock.now();
      for (const [field, column] of Object.entries(PLAIN_PATCH)) {
        if (values[field] !== undefined) {
          sets.push(`${column} = @${field}`);
          params[field] = values[field];
        }
      }
      for (const [field, column] of Object.entries(JSON_PATCH)) {
        if (values[field] !== undefined) {
          sets.push(`${column} = @${field}`);
          params[field] = values[field] === null ? null : JSON.stringify(values[field]);
        }
      }
      db.prepare(`UPDATE writing_submission SET ${sets.join(', ')} WHERE id = @id`).run(params);
      return submissionFromRow(row(id));
    },

    listByTask(taskId) {
      return db.prepare('SELECT * FROM writing_submission WHERE task_id = @taskId ORDER BY created_at, id').all({ taskId }).map(submissionFromRow);
    },

    listRecent(limit) {
      return db.prepare(`SELECT * FROM writing_submission WHERE ${SUBMITTED} ORDER BY submitted_at DESC, id DESC LIMIT @limit`).all({ limit }).map(submissionFromRow);
    },

    listByExamSession(examSessionId) {
      return db.prepare('SELECT * FROM writing_submission WHERE exam_session_id = @examSessionId ORDER BY id').all({ examSessionId }).map(submissionFromRow);
    },

    hasSubmitted(taskId) {
      return db.prepare(`SELECT 1 AS found FROM writing_submission WHERE task_id = @taskId AND ${WRITTEN} LIMIT 1`).get({ taskId }) !== undefined;
    },

    countSubmitted() {
      return db.prepare(`SELECT COUNT(*) AS n FROM writing_submission WHERE ${WRITTEN}`).get().n;
    },

    submittedGenres() {
      return db.prepare(
        `SELECT genre FROM writing_submission WHERE ${WRITTEN} AND is_first_submission = 1 ORDER BY submitted_at, id`,
      ).all().map((r) => r.genre);
    },

    lastSubmittedDay() {
      return db.prepare(`SELECT MAX(submitted_day) AS day FROM writing_submission WHERE ${WRITTEN}`).get().day ?? null;
    },

    listFirstSubmissions({ sinceDay } = {}) {
      return db.prepare(
        `SELECT task_id, genre, submitted_at, submitted_day, self_scores_json, self_total FROM writing_submission
         WHERE ${SUBMITTED} AND is_first_submission = 1 ${sinceDay ? 'AND submitted_day >= @sinceDay' : ''} ORDER BY submitted_at, id`,
      ).all(sinceDay ? { sinceDay } : undefined).map((r) => ({
        taskId: r.task_id, genre: r.genre, submittedAt: r.submitted_at, submittedDay: r.submitted_day, selfScores: parse(r.self_scores_json), selfTotal: r.self_total,
      }));
    },

    insertAiRequest(r) {
      return db.prepare(
        `INSERT INTO ai_request (submission_id, requested_at, day_key, model, status)
         VALUES (@submissionId, @requestedAt, @dayKey, @model, @status)`,
      ).run({ submissionId: r.submissionId, requestedAt: r.requestedAt, dayKey: r.dayKey, model: r.model, status: r.status }).lastInsertRowid;
    },

    finishAiRequest(id, patch) {
      db.prepare(
        `UPDATE ai_request SET status = @status, error_code = @errorCode, input_tokens = @inputTokens, output_tokens = @outputTokens, finished_at = @finishedAt
         WHERE id = @id`,
      ).run({
        id, status: patch.status, errorCode: patch.errorCode ?? null, inputTokens: patch.inputTokens ?? null,
        outputTokens: patch.outputTokens ?? null, finishedAt: patch.finishedAt,
      });
    },

    expirePendingAi({ olderThan, errorCode, finishedAt }) {
      db.prepare(
        `UPDATE ai_request SET status = 'error', error_code = @errorCode, finished_at = @finishedAt
         WHERE status = 'pending' AND requested_at < @olderThan`,
      ).run({ olderThan, errorCode, finishedAt });
      return db.prepare(
        `UPDATE writing_submission SET ai_status = 'error', ai_error_code = @errorCode
         WHERE ai_status = 'pending' AND updated_at < @olderThan`,
      ).run({ olderThan, errorCode }).changes;
    },

    countAiRequestsForDay(day) {
      return db.prepare('SELECT COUNT(*) AS n FROM ai_request WHERE day_key = @day').get({ day }).n;
    },

    aiTokensForDay(day) {
      const row = db.prepare(
        `SELECT COALESCE(SUM(input_tokens), 0) AS input_tokens, COALESCE(SUM(output_tokens), 0) AS output_tokens
         FROM ai_request WHERE day_key = @day AND status = 'ok'`,
      ).get({ day });
      return { inputTokens: row.input_tokens, outputTokens: row.output_tokens };
    },
  };
}
