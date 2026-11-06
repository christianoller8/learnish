/**
 * Port SpeakingRepository (adapters.speaking).
 * Speaking recordings and self-assessments.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} SpeakingRepository
 * @property {Function} insertRecording `insertRecording(r: NewRecording): RecordingRecord`
 * @property {Function} getRecording `getRecording(id: number): RecordingRecord | null`
 * @property {Function} listRecordings `listRecordings(q: {taskId?: string, examSessionId?: number}): RecordingRecord[]`
 * @property {Function} saveTranscript `saveTranscript(recordingId: number, t: {text: string, meta: TranscriptMeta}): RecordingRecord | null` - replaces any earlier transcript; null when the recording does not exist
 * @property {Function} insertAiFeedback `insertAiFeedback(f: NewSpeakingAiFeedback): SpeakingAiFeedbackRecord`
 * @property {Function} listAiFeedback `listAiFeedback(q: {taskId: string}): SpeakingAiFeedbackRecord[]` - newest first
 * @property {Function} deleteRecording `deleteRecording(id: number): boolean`
 * @property {Function} countRecordings `countRecordings(): number`
 * @property {Function} totalRecordingBytes `totalRecordingBytes(): number`
 * @property {Function} insertAssessment `insertAssessment(a: NewSpeakingAssessment): SpeakingAssessmentRecord`
 * @property {Function} listAssessments `listAssessments(q: {taskId?: string, examSessionId?: number}): SpeakingAssessmentRecord[]`
 * @property {Function} hasFirstAssessment `hasFirstAssessment(taskId: string): boolean`
 * @property {Function} assessedParts `assessedParts(): number[]`
 * @property {Function} lastAssessmentDay `lastAssessmentDay(): DayKey | null`
 * @property {Function} listFirstAssessments `listFirstAssessments(q?: {sinceDay?: DayKey}): {scope: 'task' | 'exam', taskId: string | null, examSessionId: number | null, createdAt: number, dayKey: DayKey, scores: object, rawTotal: number}[]` - task and exam scopes
 */

/** Method names every implementation of SpeakingRepository must provide. */
export const speakingRepositoryMethods = ["insertRecording","getRecording","listRecordings","saveTranscript","insertAiFeedback","listAiFeedback","deleteRecording","countRecordings","totalRecordingBytes","insertAssessment","listAssessments","hasFirstAssessment","assessedParts","lastAssessmentDay","listFirstAssessments"];
