// PracticeService: sessions, grading, first attempt, "mine is valid" and content reports.
import { isSessionComplete, summarizeAttempts } from '../domain/attempt-rules.js';
import { isObjectiveType } from '../domain/components.js';
import { acceptedAnswerKey, gradeAnswer } from '../domain/grading.js';
import { sessionMinutes } from '../domain/week.js';
import { idempotencyKey, xpFor, xpForAcceptance } from '../domain/xp.js';
import { gradeDto, recordAnswer } from './attempt-recorder.js';
import { conflict, invalid, notFound } from './common.js';

const PASS_RATIO = 0.8;

export function createPracticeService({ adapters, clock, gamification }) {
  const { uow, content, generated, attempts, srs, studyDays, flags, profile } = adapters;

  // Generated tasks live in their own tables; the rest of the service treats them like any other task.
  const findTask = (id) => content.getTask(id) ?? generated.getTask(id);
  const findQuestion = (id) => content.getQuestion(id) ?? generated.getQuestion(id);

  const whenNow = () => ({ now: clock.now(), day: clock.today(), examDate: profile.get().examDate });

  function createSession({ taskId, mode }) {
    const task = findTask(taskId);
    if (!task) throw notFound('No existe esa tarea.');
    if (task.pool === 'mock') throw invalid('Esta tarea solo se hace dentro de un simulacro.');
    if (!isObjectiveType(task.type)) throw invalid('Esta tarea no se corrige automáticamente.');
    if (mode === 'minitest' && task.type !== 'drill') throw invalid('El modo mini-test solo vale para los mini-tests de teoría.');
    const startedAt = clock.now();
    const id = attempts.createSession({ taskId, mode, examSessionId: null, questionCount: task.questionIds.length, startedAt });
    return { session: { id, taskId, mode, startedAt, questionCount: task.questionIds.length } };
  }

  function submitAnswers(sessionId, answers) {
    return uow.transaction(() => {
      const session = attempts.getSession(sessionId);
      if (!session) throw notFound('No existe esa sesión.');
      if (session.finishedAt !== null) throw conflict('La sesión ya está cerrada.', 'SESSION_FINISHED');
      const task = findTask(session.taskId);
      if (!task) throw notFound('Esa tarea ya no existe (se borró mientras la hacías).');
      const when = whenNow();
      const results = [];
      const items = [];
      const seen = new Set();
      let firstScore = 0;
      let firstMax = 0;
      let reviews = 0;
      for (const { questionId, response } of answers) {
        const question = findQuestion(questionId);
        if (!question || question.taskId !== session.taskId) throw invalid('Esa pregunta no es de esta tarea.');
        if (seen.has(questionId) || attempts.getSessionAttempt(sessionId, questionId)) throw conflict('Esa pregunta ya está respondida en esta sesión.', 'ALREADY_ANSWERED');
        seen.add(questionId);
        const recorded = recordAnswer(adapters, when, { sessionId, mode: session.mode, task, question, response });
        results.push(recorded.dto);
        items.push(recorded.item);
        if (recorded.isFirst) {
          firstScore += recorded.grade.score;
          firstMax += recorded.grade.maxScore;
        } else reviews += 1;
      }
      const rewards = gamification.apply({ ...when, firstScore, firstMax, reviews }, items);
      return { results, rewards };
    });
  }

  function finishSession(sessionId) {
    return uow.transaction(() => {
      const session = attempts.getSession(sessionId);
      if (!session) throw notFound('No existe esa sesión.');
      if (session.finishedAt !== null) throw conflict('La sesión ya está cerrada.', 'SESSION_FINISHED');
      const task = findTask(session.taskId);
      if (!task) throw notFound('Esa tarea ya no existe (se borró mientras la hacías).');
      const when = whenNow();
      const list = attempts.listSessionAttempts(sessionId);
      const summary = summarizeAttempts(list);
      const previouslyCompleted = attempts.taskProgress([session.taskId])[0].completedSessions;
      attempts.finishSession(sessionId, { finishedAt: when.now, ...summary });

      const complete = isSessionComplete(summary.answeredCount, session.questionCount);
      const items = [];
      const ctx = { ...when };
      if (complete) {
        // A generated task is never a first completion: no sticker, and it pays the repeat amount.
        const isGenerated = task.pool === 'generated';
        const first = previouslyCompleted === 0 && !isGenerated;
        items.push({ ...xpFor('task_complete', { first }), refType: 'session', refId: sessionId, idempotencyKey: idempotencyKey('task_complete', sessionId) });
        ctx.tasksCompleted = 1;
        ctx.minutes = sessionMinutes(session.startedAt, when.now);
        if (first) ctx.firstCompletion = { taskId: task.id, score: summary.score, maxScore: summary.maxScore };
        if (task.pool === 'minitest' && summary.score / summary.maxScore >= PASS_RATIO) {
          items.push({ ...xpFor('minitest_pass'), refType: 'task', refId: task.id, idempotencyKey: idempotencyKey('minitest_pass', task.id) });
        }
        ctx.perfectTaskEvent = task.type.startsWith('rue.') && session.questionCount >= 6 && list.every((a) => a.isFirstAttempt && a.score === a.maxScore);
      }
      const rewards = gamification.apply(ctx, items);
      return {
        session: { id: sessionId, score: summary.score, maxScore: summary.maxScore, answeredCount: summary.answeredCount, questionCount: session.questionCount, finishedAt: when.now },
        rewards,
      };
    });
  }

  function acceptAttempt(attemptId) {
    return uow.transaction(() => {
      const attempt = attempts.getAttempt(attemptId);
      if (!attempt) throw notFound('No existe ese intento.');
      const question = findQuestion(attempt.questionId);
      if (!question || question.format === 'choice') throw conflict('Solo se pueden aceptar respuestas escritas.');
      if (attempt.acceptedByUser || attempt.score >= attempt.maxScore) throw conflict('Esta respuesta ya tiene la nota completa o ya se aceptó.');
      const when = whenNow();

      attempts.acceptAttempt(attemptId, attempt.maxScore);
      attempts.addUserAcceptedAnswer(question.id, acceptedAnswerKey(attempt.response), when.now);
      if (attempt.isFirstAttempt) studyDays.addToDay(attempt.dayKey, { firstScore: attempt.maxScore - attempt.score });
      const card = srs.get('error', question.id);
      if (card && !card.retired) {
        srs.upsert({ kind: 'error', refId: question.id, box: card.box, dueDay: card.dueDay, retired: true, createdAt: card.createdAt, createdDay: attempt.dayKey });
      }
      flags.create({ taskId: attempt.taskId, questionId: question.id, response: attempt.response?.text ?? null, note: 'Respuesta aceptada por el usuario', at: when.now });

      const amount = xpForAcceptance({ isFirstAttempt: attempt.isFirstAttempt, score: attempt.score, maxScore: attempt.maxScore });
      const rewards = gamification.apply(when, [{ source: 'answer_accepted', amount, refType: 'attempt', refId: attemptId, idempotencyKey: idempotencyKey('accept', attemptId) }]);
      const grade = gradeAnswer(question, attempt.response, { userAccepted: attempts.listUserAcceptedAnswers(question.id) });
      const result = gradeDto(question, attemptId, attempt.isFirstAttempt, { ...grade, score: attempt.maxScore, correct: true, partial: false, canAccept: false, reason: undefined });
      return { result, rewards };
    });
  }

  function flagContent({ taskId, questionId = null, response = null, note = '' }) {
    const task = findTask(taskId);
    if (!task) throw notFound('No existe esa tarea.');
    if (questionId) {
      const question = findQuestion(questionId);
      if (!question || question.taskId !== taskId) throw notFound('No existe esa pregunta.');
    }
    return uow.transaction(() => {
      // Reporting a generated exercise also marks it, so the list shows it as doubtful (MEJORAS R18).
      if (task.pool === 'generated') generated.setStatus(taskId, 'flagged', note.trim() === '' ? null : note.trim(), clock.now());
      return { id: flags.create({ taskId, questionId, response, note, at: clock.now() }) };
    });
  }

  return { createSession, submitAnswers, finishSession, acceptAttempt, flagContent };
}
