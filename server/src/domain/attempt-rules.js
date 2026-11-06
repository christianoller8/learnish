// Rules of the first attempt and of practice sessions (ARCHITECTURE §6.3). Pure.

/** A question is a first attempt only when it never had any attempt (computed inside the transaction). */
export function isFirstAttempt(hasAnyAttempt) {
  return !hasAnyAttempt;
}

/** @param {{score: number, maxScore: number}[]} attempts */
export function summarizeAttempts(attempts) {
  return {
    score: attempts.reduce((total, a) => total + a.score, 0),
    maxScore: attempts.reduce((total, a) => total + a.maxScore, 0),
    answeredCount: attempts.length,
  };
}

/** A session earns "task completed" only when every question was answered. */
export function isSessionComplete(answeredCount, questionCount) {
  return questionCount > 0 && answeredCount >= questionCount;
}

/** Questions of a task not answered yet in a session, in task order. */
export function pendingQuestionIds(taskQuestionIds, answeredIds) {
  const answered = new Set(answeredIds);
  return taskQuestionIds.filter((id) => !answered.has(id));
}

/** The response sent for a question left empty: it is graded as 0 and uses the first attempt. */
export function blankResponse(format) {
  return format === 'choice' ? { choice: -1 } : { text: '' };
}

export function accuracy(score, maxScore) {
  return maxScore > 0 ? score / maxScore : 0;
}

/** Mean of rubric totals over their maximum (Writing: /20, Speaking: /60). */
export function criterionAccuracy(totals, divisor) {
  if (totals.length === 0) return 0;
  return totals.reduce((sum, total) => sum + total / divisor, 0) / totals.length;
}
