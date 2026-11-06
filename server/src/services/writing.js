// WritingService: drafts, submissions, self-assessment, model answer and AI feedback (ARCHITECTURE §6.11, §7.8).
import { AiError, DomainError } from '../domain/errors.js';
import { writingMinutes } from '../domain/week.js';
import { writingTotal } from '../domain/scoring.js';
import { idempotencyKey, xpFor } from '../domain/xp.js';
import { conflict, invalid, notFound } from './common.js';

export const AI_DAILY_LIMIT = 20;
/** A correction still pending after this long lost its request (server stopped mid-call). */
export const AI_PENDING_TIMEOUT_MS = 10 * 60_000;
const MAX_TEXT = 10_000;

const AI_ERRORS = {
  AI_KEY_INVALID: ['La clave de API no es válida o no tiene permisos.'],
  AI_BILLING: ['Tu cuenta de Anthropic no tiene saldo disponible.'],
  AI_RATE_LIMITED: ['Demasiadas peticiones; prueba en unos minutos.'],
  AI_UNAVAILABLE: ['Claude está saturado ahora mismo; inténtalo más tarde.'],
  AI_OFFLINE: ['No hay conexión con Anthropic. Revisa tu Internet.'],
  AI_REFUSED: ['Claude no ha podido corregir este texto.'],
  AI_BAD_RESPONSE: ['La respuesta llegó incompleta; vuelve a intentarlo.'],
};

export function aiErrorMessage(code) {
  return AI_ERRORS[code]?.[0] ?? 'No se ha podido pedir la corrección.';
}

export function createWritingService({ adapters, clock, ai, gamification }) {
  const { uow, content, writing, secrets, profile, exams } = adapters;

  const stamp = () => ({ now: clock.now(), day: clock.today() });

  function view(row, { withText = true } = {}) {
    const out = {
      id: row.id,
      taskId: row.taskId,
      genre: row.genre,
      examSessionId: row.examSessionId,
      status: row.status,
      wordCount: row.wordCount,
      version: row.version,
      isFirstSubmission: row.isFirstSubmission,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      submittedAt: row.submittedAt,
      selfScores: row.selfScores,
      selfTotal: row.selfTotal,
      ai: { status: row.aiStatus, feedback: row.aiFeedback, model: row.aiModel, errorCode: row.aiErrorCode },
    };
    return withText ? { ...out, text: row.text } : out;
  }

  const getRow = (id) => {
    const row = writing.get(id);
    if (!row) throw notFound('No existe esa entrega.');
    return row;
  };

  function writingTask(taskId) {
    const task = content.getTask(taskId);
    if (!task || !task.type.startsWith('writing.')) throw notFound('No existe esa tarea de Writing.');
    return task;
  }

  function tasks() {
    const practice = content.listTasks({ pool: 'practice' }).filter((t) => t.type.startsWith('writing.'));
    return {
      items: practice.map((task) => {
        const rows = writing.listByTask(task.id);
        const submitted = rows.filter((r) => r.status === 'submitted');
        const totals = submitted.map((r) => r.selfTotal).filter((v) => v !== null);
        return {
          id: task.id,
          part: task.part,
          genre: task.publicPayload.genre,
          title: task.title,
          status: submitted.length ? 'submitted' : rows.length ? 'draft' : 'new',
          lastSubmissionId: rows.at(-1)?.id ?? null,
          bestSelfTotal: totals.length ? Math.max(...totals) : null,
        };
      }),
    };
  }

  function createSubmission({ taskId, examSessionId = null }) {
    const task = writingTask(taskId);
    if (examSessionId !== null && !exams.getSession(examSessionId)) throw notFound('No existe esa sesión de simulacro.');
    const existing = writing.findDraft(taskId, examSessionId);
    if (existing) return { submission: view(existing), created: false };
    const row = writing.create({ taskId, genre: task.publicPayload.genre, examSessionId, status: 'draft', text: '', createdAt: clock.now() });
    return { submission: view(row), created: true };
  }

  function list(taskId) {
    const rows = taskId ? writing.listByTask(taskId) : writing.listRecent(50);
    return { items: rows.map((row) => view(row, { withText: false })) };
  }

  function get(id) {
    return { submission: view(getRow(id)) };
  }

  function saveDraft(id, { text, version }) {
    if (text.length > MAX_TEXT) throw invalid('El texto es demasiado largo.');
    const row = getRow(id);
    if (row.status !== 'draft') throw conflict('Esta entrega ya está entregada y no se puede editar.');
    return { submission: view(writing.update(id, { text, updatedAt: clock.now() }, version)) };
  }

  /**
   * Submits a draft. `options.version` guards against a stale editor; `options.allowEmpty` is for
   * mock exams, where an unwritten answer is simply submitted with no text.
   */
  function submit(id, options = {}) {
    return uow.transaction(() => {
      const row = getRow(id);
      if (row.status !== 'draft') throw conflict('Esta entrega ya está entregada.');
      if (!options.allowEmpty && row.text.trim() === '') throw conflict('No puedes entregar un texto vacío.');
      const { now, day } = stamp();
      // A mock paper left blank is recorded (so its report works) but is not a real piece of work:
      // no XP, no first submission, no sticker, and it does not unlock the model answer.
      const blank = row.text.trim() === '';
      const first = !blank && !writing.hasSubmitted(row.taskId);
      const updated = writing.update(id, { status: 'submitted', submittedAt: now, submittedDay: day, updatedAt: now, isFirstSubmission: first }, options.version);
      if (blank) return { submission: view(updated), rewards: gamification.apply({ now, day }, []) };
      const items = [
        { ...xpFor('writing_submit', { first }), refType: 'writing', refId: id, idempotencyKey: idempotencyKey('writing_submit', id) },
        { ...xpFor('writing_in_range', { wordCount: updated.wordCount }), refType: 'writing', refId: id, idempotencyKey: idempotencyKey('writing_in_range', id) },
      ];
      const ctx = { now, day, tasksCompleted: 1, minutes: writingMinutes(row.createdAt, now) };
      if (first) ctx.firstCompletion = { taskId: row.taskId, score: null, maxScore: null };
      const rewards = gamification.apply(ctx, items);
      return { submission: view(updated), rewards };
    });
  }

  function selfAssess(id, scores) {
    return uow.transaction(() => {
      const row = getRow(id);
      if (row.status !== 'submitted') throw conflict('Primero entrega el texto para poder autoevaluarlo.');
      const { now, day } = stamp();
      const total = writingTotal(scores);
      // A blank mock submission keeps its self-assessment but earns no XP.
      const firstTime = row.selfTotal === null && row.wordCount > 0;
      const updated = writing.update(id, { selfScores: scores, selfTotal: total, updatedAt: now });
      const items = firstTime ? [{ ...xpFor('writing_self_assess'), refType: 'writing', refId: id, idempotencyKey: idempotencyKey('writing_self_assess', id) }] : [];
      const rewards = gamification.apply({ now, day }, items);
      return { submission: view(updated), rewards };
    });
  }

  function modelAnswer(taskId) {
    const task = writingTask(taskId);
    if (!writing.hasSubmitted(taskId)) throw conflict('El texto modelo se muestra después de tu primera entrega.', 'MODEL_ANSWER_LOCKED');
    const model = task.privatePayload.modelAnswer;
    return { text: model.text, wordCount: model.text.trim().split(/\s+/).length, commentaryEs: model.commentaryEs, scores: model.scores };
  }

  function buildReviewInput(row, task) {
    const p = task.publicPayload;
    return {
      part: task.part,
      genre: row.genre,
      targetReader: p.targetReader,
      register: p.register,
      context: p.context,
      ...(task.type === 'writing.p1' ? { question: p.question, notes: p.notes } : {}),
      wordRange: p.wordRange,
      text: row.text,
      wordCount: row.wordCount,
      selfScores: row.selfScores,
    };
  }

  async function aiFeedback(id) {
    writing.expirePendingAi({ olderThan: clock.now() - AI_PENDING_TIMEOUT_MS, errorCode: 'AI_UNAVAILABLE', finishedAt: clock.now() });
    const row = getRow(id);
    if (row.status !== 'submitted') throw conflict('Solo se pueden corregir las entregas, no los borradores.');
    const apiKey = secrets.getApiKey();
    if (!apiKey) throw conflict('Guarda tu clave de API en Ajustes para pedir correcciones.', 'AI_KEY_MISSING');
    if (!profile.get().aiConsentAt) throw conflict('Tu texto se enviará a Anthropic para corregirlo. Dalo por bueno en Ajustes.', 'AI_CONSENT_REQUIRED');
    if (row.aiStatus === 'pending') throw conflict('Ya hay una corrección en curso para esta entrega.', 'AI_IN_PROGRESS');
    const { now, day } = stamp();
    if (writing.countAiRequestsForDay(day) >= AI_DAILY_LIMIT) throw new DomainError('AI_DAILY_LIMIT', `Has llegado al límite de ${AI_DAILY_LIMIT} correcciones al día.`);
    if (row.text.length > MAX_TEXT) throw invalid('El texto es demasiado largo para corregirlo.');

    const task = writingTask(row.taskId);
    const requestId = writing.insertAiRequest({ submissionId: id, requestedAt: now, dayKey: day, model: 'pending', status: 'pending' });
    writing.update(id, { aiStatus: 'pending', aiErrorCode: null });
    try {
      const { feedback, model, usage } = await ai.reviewWriting(buildReviewInput(row, task), apiKey);
      writing.finishAiRequest(requestId, { status: 'ok', inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, finishedAt: clock.now() });
      const updated = writing.update(id, { aiStatus: 'done', aiFeedback: feedback, aiModel: model, aiErrorCode: null, updatedAt: clock.now() });
      return { submission: view(updated) };
    } catch (error) {
      const code = error instanceof AiError ? error.code : 'AI_UNAVAILABLE';
      writing.finishAiRequest(requestId, { status: 'error', errorCode: code, finishedAt: clock.now() });
      writing.update(id, { aiStatus: 'error', aiErrorCode: code });
      throw new DomainError(code, aiErrorMessage(code), error instanceof AiError && error.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : undefined);
    }
  }

  return { tasks, createSubmission, list, get, saveDraft, submit, selfAssess, modelAnswer, aiFeedback, view };
}
