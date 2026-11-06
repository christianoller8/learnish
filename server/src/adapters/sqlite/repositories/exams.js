// ExamRepository and MigrationRepository over SQLite.
import { DomainError as DefaultDomainError } from '../../errors.js';

const pad = (n) => String(n).padStart(2, '0');

/** Local `YYYY-MM-DD` of an epoch in ms (the server runs on the user's PC, ARCHITECTURE §6.13). */
function localDay(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const sessionFromRow = (row) => ({
  id: row.id,
  examId: row.exam_id,
  status: row.status,
  allowPause: row.allow_pause === 1,
  currentPaper: row.current_paper,
  papers: JSON.parse(row.papers_json),
  startedAt: row.started_at,
  finishedAt: row.finished_at,
  overallScale: row.overall_scale,
  grade: row.grade,
});

const SESSION_PATCH = {
  status: 'status',
  allowPause: 'allow_pause',
  currentPaper: 'current_paper',
  finishedAt: 'finished_at',
  overallScale: 'overall_scale',
  grade: 'grade',
};

/**
 * @param {import('../driver.js').Db} db
 * @param {{ DomainError?: typeof DefaultDomainError }} [options]
 * @returns {import('../../../ports/exams.js').ExamRepository}
 */
export function createExamRepository(db, { DomainError = DefaultDomainError } = {}) {
  const row = (id) => db.prepare('SELECT * FROM exam_session WHERE id = @id').get({ id });
  return {
    createSession(s) {
      const id = db.prepare(
        `INSERT INTO exam_session (exam_id, status, allow_pause, current_paper, papers_json, started_at)
         VALUES (@examId, 'in_progress', @allowPause, @currentPaper, @papers, @startedAt)`,
      ).run({ examId: s.examId, allowPause: s.allowPause, currentPaper: s.currentPaper ?? null, papers: JSON.stringify(s.papers ?? {}), startedAt: s.startedAt }).lastInsertRowid;
      return sessionFromRow(row(id));
    },

    getSession(id) {
      const r = row(id);
      return r ? sessionFromRow(r) : null;
    },

    updateSession(id, patch) {
      if (!row(id)) throw new DomainError('NOT_FOUND', 'No se encuentra ese simulacro.');
      const sets = [];
      const params = { id };
      for (const [field, column] of Object.entries(SESSION_PATCH)) {
        if (patch[field] !== undefined) {
          sets.push(`${column} = @${field}`);
          params[field] = patch[field];
        }
      }
      if (patch.papers !== undefined) {
        sets.push('papers_json = @papers');
        params.papers = JSON.stringify(patch.papers);
      }
      if (sets.length > 0) db.prepare(`UPDATE exam_session SET ${sets.join(', ')} WHERE id = @id`).run(params);
      return sessionFromRow(row(id));
    },

    findInProgress(examId) {
      const r = db.prepare("SELECT * FROM exam_session WHERE exam_id = @examId AND status = 'in_progress'").get({ examId });
      return r ? sessionFromRow(r) : null;
    },

    listSessions({ examId, status } = {}) {
      const where = [];
      const params = {};
      if (examId !== undefined) {
        where.push('exam_id = @examId');
        params.examId = examId;
      }
      if (status !== undefined) {
        where.push('status = @status');
        params.status = status;
      }
      return db.prepare(`SELECT * FROM exam_session ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY started_at DESC, id DESC`).all(params).map(sessionFromRow);
    },

    upsertAnswers(sessionId, answers, at) {
      if (answers.length === 0) return 0;
      return db.transaction(() => {
        const statement = db.prepare(
          `INSERT INTO exam_answer (exam_session_id, question_id, response_json, updated_at) VALUES (@sessionId, @questionId, @response, @at)
           ON CONFLICT(exam_session_id, question_id) DO UPDATE SET response_json = excluded.response_json, updated_at = excluded.updated_at`,
        );
        for (const answer of answers) statement.run({ sessionId, questionId: answer.questionId, response: JSON.stringify(answer.response), at });
        return answers.length;
      });
    },

    getAnswers(sessionId) {
      const out = {};
      for (const r of db.prepare('SELECT question_id, response_json FROM exam_answer WHERE exam_session_id = @sessionId ORDER BY question_id').all({ sessionId })) {
        out[r.question_id] = JSON.parse(r.response_json);
      }
      return out;
    },

    savePaperResult(r) {
      db.prepare(
        `INSERT INTO exam_paper_result (exam_session_id, paper, status, components_json, breakdown_json, completed_at)
         VALUES (@sessionId, @paper, @status, @components, @breakdown, @completedAt)
         ON CONFLICT(exam_session_id, paper) DO UPDATE SET status = excluded.status, components_json = excluded.components_json,
           breakdown_json = excluded.breakdown_json, completed_at = excluded.completed_at`,
      ).run({
        sessionId: r.sessionId, paper: r.paper, status: r.status, components: JSON.stringify(r.components ?? {}),
        breakdown: JSON.stringify(r.breakdown ?? []), completedAt: r.completedAt,
      });
    },

    listPaperResults(sessionId) {
      return db.prepare('SELECT * FROM exam_paper_result WHERE exam_session_id = @sessionId ORDER BY completed_at, paper').all({ sessionId }).map((r) => ({
        sessionId: r.exam_session_id, paper: r.paper, status: r.status, components: JSON.parse(r.components_json),
        breakdown: JSON.parse(r.breakdown_json), completedAt: r.completed_at,
      }));
    },

    countCompleted() {
      return db.prepare("SELECT COUNT(*) AS n FROM exam_session WHERE status = 'completed'").get().n;
    },

    bestOverall() {
      return db.prepare("SELECT MAX(overall_scale) AS best FROM exam_session WHERE status = 'completed'").get().best ?? null;
    },

    lastCompletedDay() {
      const last = db.prepare("SELECT MAX(finished_at) AS at FROM exam_session WHERE status = 'completed'").get().at;
      return last === null || last === undefined ? null : localDay(last);
    },

    firstCompletedByExam() {
      return db.prepare(
        `SELECT s.exam_id, s.finished_at, s.overall_scale FROM exam_session s
         WHERE s.status = 'completed' AND s.id = (
           SELECT c.id FROM exam_session c WHERE c.exam_id = s.exam_id AND c.status = 'completed' ORDER BY c.finished_at, c.id LIMIT 1)
         ORDER BY s.finished_at, s.exam_id`,
      ).all().map((r) => ({ examId: r.exam_id, finishedAt: r.finished_at, overall: r.overall_scale }));
    },
  };
}

/**
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/migration.js').MigrationRepository}
 */
export function createMigrationRepository(db) {
  return {
    getImport(sourceKey) {
      const r = db.prepare('SELECT * FROM legacy_import WHERE source_key = @sourceKey').get({ sourceKey });
      return r ? { sourceKey: r.source_key, importedAt: r.imported_at, summary: JSON.parse(r.summary_json), rawSnapshot: r.payload_json } : null;
    },
    saveImport(record) {
      db.prepare(
        `INSERT INTO legacy_import (source_key, imported_at, payload_json, summary_json) VALUES (@sourceKey, @importedAt, @payload, @summary)
         ON CONFLICT(source_key) DO UPDATE SET imported_at = excluded.imported_at, payload_json = excluded.payload_json, summary_json = excluded.summary_json`,
      ).run({ sourceKey: record.sourceKey, importedAt: record.importedAt, payload: record.rawSnapshot, summary: JSON.stringify(record.summary ?? {}) });
    },
  };
}
