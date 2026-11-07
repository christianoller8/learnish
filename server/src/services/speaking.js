// SpeakingService: recordings and self-assessments (ARCHITECTURE §7.9).
import { DomainError } from '../domain/errors.js';
import { speakingRaw } from '../domain/scoring.js';
import { MINUTES } from '../domain/week.js';
import { idempotencyKey, xpFor } from '../domain/xp.js';
import { conflict, invalid, notFound } from './common.js';

export const MAX_DURATION_MS = 300_000;
export const MAX_RECORDING_BYTES = 10 * 1024 * 1024;
export const STORAGE_LIMIT_BYTES = 1024 * 1024 * 1024;
export const AUDIO_TYPES = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a' };

/**
 * Parses a single `bytes=a-b` range. Returns undefined when the header is not a single byte range
 * (the whole file is sent) and null when it cannot be satisfied.
 */
export function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
  if (!match || (match[1] === '' && match[2] === '')) return undefined;
  let start;
  let end;
  if (match[1] === '') {
    const suffix = Number(match[2]);
    if (suffix === 0) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (start >= size || start > end) return null;
  return { start, end };
}

/** What the client sees of a recording: its metadata, the URL of the audio and its transcript (R19), never the file name. */
export const recordingView = (row) => ({
  id: row.id,
  taskId: row.taskId,
  part: row.part,
  promptIndex: row.promptIndex,
  examSessionId: row.examSessionId,
  mimeType: row.mimeType,
  durationMs: row.durationMs,
  sizeBytes: row.sizeBytes,
  createdAt: row.createdAt,
  url: `/api/speaking/recordings/${row.id}/audio`,
  transcript: row.transcript === null || row.transcriptMeta === null ? null : { text: row.transcript, ...row.transcriptMeta },
});

export function createSpeakingService({ adapters, clock, storage, gamification }) {
  const { uow, content, speaking, exams } = adapters;

  function speakingTask(taskId) {
    const task = content.getTask(taskId);
    if (!task || !task.type.startsWith('speaking.')) throw notFound('No existe esa tarea de Speaking.');
    return task;
  }

  function tasks() {
    const practice = content.listTasks({ pool: 'practice' }).filter((t) => t.type.startsWith('speaking.'));
    return {
      items: practice.map((task) => {
        const list = speaking.listAssessments({ taskId: task.id });
        return { id: task.id, part: task.part, title: task.title, status: list.length ? 'done' : 'new', lastAssessedAt: list.at(-1)?.createdAt ?? null };
      }),
    };
  }

  async function uploadRecording({ taskId, part, promptIndex = 0, durationMs, examSessionId = null, mimeType, data }) {
    const task = speakingTask(taskId);
    const ext = AUDIO_TYPES[String(mimeType).split(';')[0].trim().toLowerCase()];
    if (!ext) throw invalid('Formato de audio no admitido.');
    if (durationMs > MAX_DURATION_MS) throw invalid('La grabación es demasiado larga (máximo 5 minutos).');
    if (data.length > MAX_RECORDING_BYTES) throw new DomainError('PAYLOAD_TOO_LARGE', 'El audio supera los 10 MB.');
    if (examSessionId !== null && !exams.getSession(examSessionId)) throw notFound('No existe esa sesión de simulacro.');
    if (speaking.totalRecordingBytes() + data.length > STORAGE_LIMIT_BYTES) {
      throw new DomainError('STORAGE_FULL', 'Las grabaciones ocupan ya 1 GB. Borra alguna para seguir grabando.');
    }
    const row = speaking.insertRecording({ taskId, part: part ?? task.part, promptIndex, examSessionId, mimeType, durationMs, sizeBytes: data.length, createdAt: clock.now() });
    try {
      await storage.save({ id: row.id, ext, data });
    } catch (error) {
      speaking.deleteRecording(row.id);
      throw error;
    }
    const rewards = uow.transaction(() => gamification.apply({}, []));
    return { recording: recordingView(row), rewards };
  }

  function listRecordings(query) {
    return { items: speaking.listRecordings(query).map(recordingView) };
  }

  function getRecording(id) {
    const row = speaking.getRecording(id);
    if (!row) throw notFound('No existe esa grabación.');
    return row;
  }

  async function deleteRecording(id) {
    const row = getRecording(id);
    speaking.deleteRecording(id);
    await storage.remove(row.fileName);
  }

  /**
   * Opens the audio of a recording, honouring a `Range: bytes=a-b` header.
   * @returns {Promise<{ status: 200|206|416, headers: Record<string, string|number>, stream?: import('node:stream').Readable }>}
   */
  async function audio(id, rangeHeader) {
    const row = getRecording(id);
    const info = await storage.stat(row.fileName);
    if (!info) throw notFound('El archivo de audio ya no existe.');
    const { size } = info;
    const headers = { 'Content-Type': String(row.mimeType).split(';')[0], 'Accept-Ranges': 'bytes' };
    const range = rangeHeader ? parseRange(rangeHeader, size) : undefined;
    if (range === null) return { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } };
    if (!range) return { status: 200, headers: { ...headers, 'Content-Length': size }, stream: storage.createReadStream(row.fileName) };
    return {
      status: 206,
      headers: { ...headers, 'Content-Range': `bytes ${range.start}-${range.end}/${size}`, 'Content-Length': range.end - range.start + 1 },
      stream: storage.createReadStream(row.fileName, range),
    };
  }

  function createAssessment({ taskId = null, examSessionId = null, scores, notes = '' }) {
    if ((taskId === null) === (examSessionId === null)) throw invalid('Indica la tarea o la sesión de simulacro, pero no las dos.');
    return uow.transaction(() => {
      const now = clock.now();
      const day = clock.today();
      const rawTotal = speakingRaw(scores);
      let record;
      let items = [];
      const ctx = { now, day };
      if (taskId !== null) {
        const task = speakingTask(taskId);
        const first = !speaking.hasFirstAssessment(taskId);
        record = speaking.insertAssessment({ scope: 'task', taskId, part: task.part, examSessionId: null, scores, rawTotal, isFirst: first, notes, createdAt: now, dayKey: day });
        items = [{ ...xpFor('speaking_assess', { first }), refType: 'speaking', refId: record.id, idempotencyKey: idempotencyKey('speaking_assess', record.id) }];
        ctx.tasksCompleted = 1;
        ctx.minutes = MINUTES.speakingAssessment;
        if (first) ctx.firstCompletion = { taskId, score: rawTotal, maxScore: 60 };
      } else {
        const session = exams.getSession(examSessionId);
        if (!session) throw notFound('No existe esa sesión de simulacro.');
        if (speaking.listAssessments({ examSessionId }).length > 0) throw conflict('Este simulacro ya tiene su autoevaluación de Speaking.');
        record = speaking.insertAssessment({ scope: 'exam', taskId: null, part: null, examSessionId, scores, rawTotal, isFirst: true, notes, createdAt: now, dayKey: day });
      }
      const rewards = gamification.apply(ctx, items);
      return {
        assessment: { id: record.id, scope: record.scope, taskId: record.taskId, examSessionId: record.examSessionId, scores: record.scores, rawTotal, isFirst: record.isFirst, createdAt: now },
        rewards,
      };
    });
  }

  function listAssessments(query) {
    return { items: speaking.listAssessments(query) };
  }

  return { tasks, audio, uploadRecording, listRecordings, getRecording, deleteRecording, createAssessment, listAssessments, recordingView };
}
