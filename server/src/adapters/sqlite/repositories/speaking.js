// SpeakingRepository over SQLite: recordings (metadata only; audio lives on disk) and self assessments.

/** File extension per accepted audio mime type (parameters such as `;codecs=opus` are ignored). */
const EXTENSIONS = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a' };

/** @param {string} mimeType @returns {'webm'|'ogg'|'m4a'|null} */
export function extensionForMime(mimeType) {
  return EXTENSIONS[String(mimeType).split(';')[0].trim().toLowerCase()] ?? null;
}

const recordingFromRow = (row) => ({
  id: row.id,
  taskId: row.task_id,
  part: row.part,
  promptIndex: row.prompt_index,
  examSessionId: row.exam_session_id,
  fileName: row.file_name,
  mimeType: row.mime_type,
  durationMs: row.duration_ms,
  sizeBytes: row.size_bytes,
  createdAt: row.created_at,
  transcript: row.transcript,
  transcriptMeta: row.transcript_json === null ? null : JSON.parse(row.transcript_json),
});

const aiFeedbackFromRow = (row) => ({
  id: row.id,
  taskId: row.task_id,
  recordingIds: JSON.parse(row.recording_ids_json),
  transcripts: JSON.parse(row.transcripts_json),
  feedback: JSON.parse(row.feedback_json),
  model: row.model,
  createdAt: row.created_at,
  dayKey: row.day_key,
});

const assessmentFromRow = (row) => ({
  id: row.id,
  scope: row.scope,
  taskId: row.task_id,
  part: row.part,
  examSessionId: row.exam_session_id,
  scores: JSON.parse(row.scores_json),
  rawTotal: row.raw_total,
  isFirst: row.is_first === 1,
  notes: row.notes,
  createdAt: row.created_at,
  dayKey: row.day_key,
});

/** WHERE clause and params for the optional `taskId` / `examSessionId` filters. */
function filterBy({ taskId, examSessionId } = {}) {
  const where = [];
  const params = {};
  if (taskId !== undefined) {
    where.push('task_id = @taskId');
    params.taskId = taskId;
  }
  if (examSessionId !== undefined) {
    where.push('exam_session_id = @examSessionId');
    params.examSessionId = examSessionId;
  }
  return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

/**
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/speaking.js').SpeakingRepository}
 */
export function createSpeakingRepository(db) {
  const recording = (id) => db.prepare('SELECT * FROM speaking_recording WHERE id = @id').get({ id });
  return {
    insertRecording(r) {
      const ext = extensionForMime(r.mimeType);
      if (!ext) throw new Error(`Unsupported audio type "${r.mimeType}"`);
      const id = db.transaction(() => {
        const newId = db.prepare(
          `INSERT INTO speaking_recording (task_id, part, prompt_index, exam_session_id, file_name, mime_type, duration_ms, size_bytes, created_at)
           VALUES (@taskId, @part, @promptIndex, @examSessionId, 'pending', @mimeType, @durationMs, @sizeBytes, @createdAt)`,
        ).run({
          taskId: r.taskId, part: r.part, promptIndex: r.promptIndex ?? 0, examSessionId: r.examSessionId ?? null, mimeType: r.mimeType,
          durationMs: r.durationMs, sizeBytes: r.sizeBytes, createdAt: r.createdAt,
        }).lastInsertRowid;
        db.prepare('UPDATE speaking_recording SET file_name = @fileName WHERE id = @id').run({ id: newId, fileName: `${newId}.${ext}` });
        return newId;
      });
      return recordingFromRow(recording(id));
    },

    getRecording(id) {
      const row = recording(id);
      return row ? recordingFromRow(row) : null;
    },

    listRecordings(q) {
      const { clause, params } = filterBy(q);
      return db.prepare(`SELECT * FROM speaking_recording ${clause} ORDER BY created_at, id`).all(params).map(recordingFromRow);
    },

    saveTranscript(recordingId, { text, meta }) {
      const changes = db.prepare('UPDATE speaking_recording SET transcript = @text, transcript_json = @meta WHERE id = @recordingId').run({
        recordingId, text, meta: JSON.stringify(meta),
      }).changes;
      return changes > 0 ? recordingFromRow(recording(recordingId)) : null;
    },

    insertAiFeedback(f) {
      const id = db.prepare(
        `INSERT INTO speaking_ai_feedback (task_id, recording_ids_json, transcripts_json, feedback_json, model, created_at, day_key)
         VALUES (@taskId, @recordingIds, @transcripts, @feedback, @model, @createdAt, @dayKey)`,
      ).run({
        taskId: f.taskId, recordingIds: JSON.stringify(f.recordingIds), transcripts: JSON.stringify(f.transcripts), feedback: JSON.stringify(f.feedback),
        model: f.model, createdAt: f.createdAt, dayKey: f.dayKey,
      }).lastInsertRowid;
      return aiFeedbackFromRow(db.prepare('SELECT * FROM speaking_ai_feedback WHERE id = @id').get({ id }));
    },

    listAiFeedback({ taskId }) {
      return db.prepare('SELECT * FROM speaking_ai_feedback WHERE task_id = @taskId ORDER BY created_at DESC, id DESC').all({ taskId }).map(aiFeedbackFromRow);
    },

    deleteRecording(id) {
      return db.prepare('DELETE FROM speaking_recording WHERE id = @id').run({ id }).changes > 0;
    },

    countRecordings() {
      return db.prepare('SELECT COUNT(*) AS n FROM speaking_recording').get().n;
    },

    totalRecordingBytes() {
      return db.prepare('SELECT COALESCE(SUM(size_bytes), 0) AS n FROM speaking_recording').get().n;
    },

    insertAssessment(a) {
      const id = db.prepare(
        `INSERT INTO speaking_assessment (scope, task_id, part, exam_session_id, scores_json, raw_total, is_first, notes, created_at, day_key)
         VALUES (@scope, @taskId, @part, @examSessionId, @scores, @rawTotal, @isFirst, @notes, @createdAt, @dayKey)`,
      ).run({
        scope: a.scope, taskId: a.taskId ?? null, part: a.part ?? null, examSessionId: a.examSessionId ?? null, scores: JSON.stringify(a.scores),
        rawTotal: a.rawTotal, isFirst: a.isFirst, notes: a.notes ?? '', createdAt: a.createdAt, dayKey: a.dayKey,
      }).lastInsertRowid;
      return assessmentFromRow(db.prepare('SELECT * FROM speaking_assessment WHERE id = @id').get({ id }));
    },

    listAssessments(q) {
      const { clause, params } = filterBy(q);
      return db.prepare(`SELECT * FROM speaking_assessment ${clause} ORDER BY created_at, id`).all(params).map(assessmentFromRow);
    },

    hasFirstAssessment(taskId) {
      return db.prepare("SELECT 1 AS found FROM speaking_assessment WHERE scope = 'task' AND task_id = @taskId AND is_first = 1 LIMIT 1").get({ taskId }) !== undefined;
    },

    assessedParts() {
      return db.prepare("SELECT DISTINCT part FROM speaking_assessment WHERE scope = 'task' AND part IS NOT NULL ORDER BY part").all().map((r) => r.part);
    },

    lastAssessmentDay() {
      return db.prepare('SELECT MAX(day_key) AS day FROM speaking_assessment').get().day ?? null;
    },

    listFirstAssessments({ sinceDay } = {}) {
      return db.prepare(
        `SELECT scope, task_id, exam_session_id, created_at, day_key, scores_json, raw_total FROM speaking_assessment
         WHERE is_first = 1 ${sinceDay ? 'AND day_key >= @sinceDay' : ''} ORDER BY created_at, id`,
      ).all(sinceDay ? { sinceDay } : undefined).map((r) => ({
        scope: r.scope, taskId: r.task_id, examSessionId: r.exam_session_id, createdAt: r.created_at, dayKey: r.day_key,
        scores: JSON.parse(r.scores_json), rawTotal: r.raw_total,
      }));
    },
  };
}
