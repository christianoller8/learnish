/**
 * Port ExamRepository (adapters.exams).
 * Mock exam sessions.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} ExamRepository
 * @property {Function} createSession `createSession(s: NewExamSession): ExamSessionRecord`
 * @property {Function} getSession `getSession(id: number): ExamSessionRecord | null`
 * @property {Function} updateSession `updateSession(id: number, patch: object): ExamSessionRecord`
 * @property {Function} findInProgress `findInProgress(examId: string): ExamSessionRecord | null`
 * @property {Function} listSessions `listSessions(q?: {examId?: string, status?: string}): ExamSessionRecord[]`
 * @property {Function} upsertAnswers `upsertAnswers(sessionId: number, answers: {questionId: string, response: Response}[], at: number): number`
 * @property {Function} getAnswers `getAnswers(sessionId: number): Record<string, Response>`
 * @property {Function} savePaperResult `savePaperResult(r: PaperResultRecord): void` - upsert by (session, paper)
 * @property {Function} listPaperResults `listPaperResults(sessionId: number): PaperResultRecord[]`
 * @property {Function} countCompleted `countCompleted(): number`
 * @property {Function} bestOverall `bestOverall(): number | null`
 * @property {Function} lastCompletedDay `lastCompletedDay(): DayKey | null`
 * @property {Function} firstCompletedByExam `firstCompletedByExam(): {examId: string, finishedAt: number, overall: number | null}[]`
 */

/** Method names every implementation of ExamRepository must provide. */
export const examRepositoryMethods = ["createSession","getSession","updateSession","findInProgress","listSessions","upsertAnswers","getAnswers","savePaperResult","listPaperResults","countCompleted","bestOverall","lastCompletedDay","firstCompletedByExam"];
