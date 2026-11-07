// Shared by practice, review and mock exams: grade one answer, store the attempt, keep the error
// card in step and say how much XP it earned. Call it inside the transaction of the use case.
import { isFirstAttempt } from '../domain/attempt-rules.js';
import { gradeAnswer } from '../domain/grading.js';
import { scheduleErrorAfterWrong, scheduleErrorReview } from '../domain/srs.js';
import { idempotencyKey, xpFor } from '../domain/xp.js';

/**
 * @typedef {{ questionId: string, attemptId: number, score: number, maxScore: number, correct: boolean, partial: boolean,
 *   isFirstAttempt: boolean, reason?: string, correctAnswer: object, acceptedAnswers: string[], explanationEs: string,
 *   canAccept: boolean, evidence?: string }} GradeDto  `evidence` only comes with a graded answer, never before
 */

/** DTO of ARCHITECTURE §7.1 from a grade. */
export function gradeDto(question, attemptId, isFirst, grade) {
  const dto = {
    questionId: question.id,
    attemptId,
    score: grade.score,
    maxScore: grade.maxScore,
    correct: grade.correct,
    partial: grade.partial,
    isFirstAttempt: isFirst,
    correctAnswer: grade.correctAnswer,
    acceptedAnswers: grade.acceptedAnswers,
    explanationEs: grade.explanationEs,
    canAccept: grade.canAccept,
  };
  if (grade.reason) dto.reason = grade.reason;
  if (grade.evidence) dto.evidence = grade.evidence;
  return dto;
}

/**
 * @param {object} adapters
 * @param {{ now: number, day: string, examDate: string|null }} when
 * @param {{ sessionId: number, mode: string, task: object, question: object, response: unknown }} input
 */
export function recordAnswer(adapters, when, { sessionId, mode, task, question, response }) {
  const { attempts, srs } = adapters;
  // Generated tasks have keys nobody reviewed: they never count as a first attempt, so they stay out of statistics,
  // and they do not feed the error cards either (MEJORAS R18).
  const isGenerated = task.pool === 'generated';
  const grade = gradeAnswer(question, response, { userAccepted: attempts.listUserAcceptedAnswers(question.id) });
  const isFirst = !isGenerated && isFirstAttempt(attempts.hasAnyAttempt(question.id));
  const attemptId = attempts.insertAttempt({
    questionId: question.id,
    sessionId,
    taskId: task.id,
    taskType: task.type,
    component: question.component,
    mode,
    response,
    score: grade.score,
    maxScore: grade.maxScore,
    isCorrect: grade.correct,
    isFirstAttempt: isFirst,
    answeredAt: when.now,
    dayKey: when.day,
  });

  // Error card: a scheduled review (mode review on a due card) climbs the boxes; anything else only
  // creates or resets the card after a mistake.
  const card = isGenerated ? null : srs.get('error', question.id);
  let cardAfter = null;
  const scheduled = mode === 'review' && card && !card.retired && card.dueDay <= when.day;
  if (isGenerated) {
    // No card, no review: a doubtful key must not chase the student.
  } else if (scheduled) {
    cardAfter = scheduleErrorReview(card, grade.correct, { today: when.day, examDate: when.examDate });
    srs.insertReview({ cardId: card.id, kind: 'error', grade: grade.correct ? 'good' : 'again', boxBefore: card.box, boxAfter: cardAfter.box, reviewedAt: when.now, dayKey: when.day });
  } else if (!grade.correct) {
    cardAfter = scheduleErrorAfterWrong(card, when.day);
  }
  if (cardAfter) {
    srs.upsert({
      kind: 'error',
      refId: question.id,
      box: cardAfter.box,
      dueDay: cardAfter.dueDay,
      retired: cardAfter.retired,
      lapses: cardAfter.lapses,
      reviews: (card?.reviews ?? 0) + (scheduled ? 1 : 0),
      lastReviewedAt: scheduled ? when.now : card?.lastReviewedAt ?? null,
      createdAt: when.now,
      createdDay: when.day,
    });
  }

  const xpRule = isGenerated
    ? xpFor('ai_practice', { score: grade.score, maxScore: grade.maxScore })
    : xpFor('question', { isFirstAttempt: isFirst, score: grade.score, maxScore: grade.maxScore });
  return {
    dto: gradeDto(question, attemptId, isFirst, grade),
    isFirst,
    grade,
    card: cardAfter,
    item: { ...xpRule, refType: 'attempt', refId: attemptId, idempotencyKey: idempotencyKey('attempt', attemptId) },
  };
}
