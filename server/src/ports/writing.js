/**
 * Port WritingRepository (adapters.writing).
 * Writing drafts, submissions and AI requests.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} WritingRepository
 * @property {Function} create `create(s: NewWritingSubmission): WritingSubmissionRecord`
 * @property {Function} get `get(id: number): WritingSubmissionRecord | null`
 * @property {Function} findDraft `findDraft(taskId: string, examSessionId: number | null): WritingSubmissionRecord | null`
 * @property {Function} update `update(id: number, patch: object, expectedVersion?: number): WritingSubmissionRecord` - throws DomainError STALE_DRAFT when the version does not match
 * @property {Function} listByTask `listByTask(taskId: string): WritingSubmissionRecord[]`
 * @property {Function} listRecent `listRecent(limit: number): WritingSubmissionRecord[]`
 * @property {Function} listByExamSession `listByExamSession(examSessionId: number): WritingSubmissionRecord[]`
 * @property {Function} hasSubmitted `hasSubmitted(taskId: string): boolean`
 * @property {Function} countSubmitted `countSubmitted(): number`
 * @property {Function} submittedGenres `submittedGenres(): Genre[]`
 * @property {Function} lastSubmittedDay `lastSubmittedDay(): DayKey | null`
 * @property {Function} listFirstSubmissions `listFirstSubmissions(q?: {sinceDay?: DayKey}): {taskId: string, genre: Genre, submittedAt: number, submittedDay: DayKey, selfScores: object | null, selfTotal: number | null}[]`
 * @property {Function} insertAiRequest `insertAiRequest(r: NewAiRequest): number`
 * @property {Function} finishAiRequest `finishAiRequest(id: number, patch: {status: string, errorCode?: string, inputTokens?: number, outputTokens?: number, finishedAt: number}): void`
 * @property {Function} countAiRequestsForDay `countAiRequestsForDay(day: DayKey): number`
 * @property {Function} aiTokensForDay `aiTokensForDay(day: DayKey): {inputTokens: number, outputTokens: number}` - tokens of the feedback requests that finished ok that day (cache tokens are not stored)
 * @property {Function} expirePendingAi `expirePendingAi(q: {olderThan: number, errorCode: string, finishedAt: number}): number` - turns pending AI feedback (submissions last touched before `olderThan`, and ai_request rows requested before it) into 'error'; returns the number of submissions expired
 */

/** Method names every implementation of WritingRepository must provide. */
export const writingRepositoryMethods = ["create","get","findDraft","update","listByTask","listRecent","listByExamSession","hasSubmitted","countSubmitted","submittedGenres","lastSubmittedDay","listFirstSubmissions","insertAiRequest","finishAiRequest","countAiRequestsForDay","aiTokensForDay","expirePendingAi"];
