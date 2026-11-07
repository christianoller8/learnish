/**
 * Port AttemptRepository (adapters.attempts).
 * Practice sessions and question attempts.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} AttemptRepository
 * @property {Function} createSession `createSession(s: {taskId: string, mode: AttemptMode, examSessionId: number | null, questionCount: number, startedAt: number}): number`
 * @property {Function} latestReviewSession `latestReviewSession(): SessionRecord | null` - the most recent session of mode review, to attach error-card answers to
 * @property {Function} getSession `getSession(id: number): SessionRecord | null`
 * @property {Function} finishSession `finishSession(id: number, s: {finishedAt: number, score: number, maxScore: number, answeredCount: number}): void`
 * @property {Function} hasAnyAttempt `hasAnyAttempt(questionId: string): boolean`
 * @property {Function} getSessionAttempt `getSessionAttempt(sessionId: number, questionId: string): AttemptRecord | null`
 * @property {Function} insertAttempt `insertAttempt(a: NewAttempt): number`
 * @property {Function} getAttempt `getAttempt(id: number): AttemptRecord | null`
 * @property {Function} listSessionAttempts `listSessionAttempts(sessionId: number): AttemptRecord[]`
 * @property {Function} acceptAttempt `acceptAttempt(id: number, score: number): void` - sets accepted_by_user = 1 and is_correct = 1
 * @property {Function} addUserAcceptedAnswer `addUserAcceptedAnswer(questionId: string, answerNorm: string, at: number): void`
 * @property {Function} listUserAcceptedAnswers `listUserAcceptedAnswers(questionId: string): string[]`
 * @property {Function} aggregateFirstAttempts `aggregateFirstAttempts(q: {by: 'component' | 'type', sinceDay?: DayKey}): {key: string, score: number, maxScore: number, count: number, fullCount: number}[]`
 * @property {Function} listFirstAttempts `listFirstAttempts(q: {component?: Component, sinceDay?: DayKey, limit: number}): FirstAttemptRow[]` - the `limit` most recent first attempts, returned oldest first; joins content_task for the title
 * @property {Function} firstAttemptsByWeek `firstAttemptsByWeek(q?: {sinceDay?: DayKey}): {weekStart: DayKey, component: Component, score: number, maxScore: number, count: number}[]` - Monday of each week computed in SQL from day_key; ordered by week then component
 * @property {Function} recentFirstAttempts `recentFirstAttempts(limit: number): {questionId: string, isCorrect: boolean, answeredAt: number}[]` - most recent first
 * @property {Function} countFirstAttempts `countFirstAttempts(q?: {type?: TaskType, fullOnly?: boolean}): number`
 * @property {Function} taskProgress `taskProgress(taskIds: string[]): TaskProgressRow[]` - review-mode sessions are ignored; {taskId, sessions, completedSessions, bestScore, bestMax, lastAt, firstCompletedAt}
 * @property {Function} recentTypeAccuracy `recentTypeAccuracy(type: TaskType, limit: number): {score: number, maxScore: number, count: number}` - last N first attempts of that type
 * @property {Function} practiceTypeStats `practiceTypeStats(): {type: TaskType, score: number, maxScore: number, count: number, unseenTasks: number, totalTasks: number, lastDay: DayKey | null}[]` - one per practice target type
 * @property {Function} nextPracticeTask `nextPracticeTask(type: TaskType): string | null` - first without sessions; otherwise the least recent
 * @property {Function} completedTaskTypes `completedTaskTypes(paper: Paper): TaskType[]` - types with at least one finished, fully answered session
 * @property {Function} countPassedMinitests `countPassedMinitests(threshold: number): number` - distinct tasks with ratio >= threshold
 * @property {Function} topWrongTags `topWrongTags(q: {sinceDay: DayKey, limit: number}): {tag: string, count: number}[]` - tags of failed first attempts
 */

/** Method names every implementation of AttemptRepository must provide. */
export const attemptRepositoryMethods = ["createSession","latestReviewSession","getSession","finishSession","hasAnyAttempt","getSessionAttempt","insertAttempt","getAttempt","listSessionAttempts","acceptAttempt","addUserAcceptedAnswer","listUserAcceptedAnswers","aggregateFirstAttempts","listFirstAttempts","firstAttemptsByWeek","recentFirstAttempts","countFirstAttempts","taskProgress","recentTypeAccuracy","practiceTypeStats","nextPracticeTask","completedTaskTypes","countPassedMinitests","topWrongTags"];
