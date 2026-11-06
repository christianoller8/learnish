import { describe, expect, it } from 'vitest';
import { contractSuite, day } from './support.js';

const recording = (over = {}) => ({
  taskId: 'speaking-p1-001', part: 1, promptIndex: 0, examSessionId: null, mimeType: 'audio/webm', durationMs: 30_000, sizeBytes: 1000, createdAt: 100, ...over,
});
const scores = (over = {}) => ({ grammarVocabulary: 4, discourseManagement: 3, pronunciation: 4, interactiveCommunication: 3, globalAchievement: 4, ...over });
const assessment = (over = {}) => ({
  scope: 'task', taskId: 'speaking-p1-001', part: 1, examSessionId: null, scores: scores(), rawTotal: 44, isFirst: true, notes: '', createdAt: 100, dayKey: day(1), ...over,
});

/** Contract of SpeakingRepository (adapters.speaking). */
export function runSpeakingContract(label, makeAdapters) {
  contractSuite(`SpeakingRepository contract: ${label}`, makeAdapters, (use) => {
    describe('recordings', () => {
      it('inserts a recording and derives the file name from its id and mime type', () => {
        const { speaking } = use().adapters;
        const rec = speaking.insertRecording(recording());
        expect(rec).toEqual({ ...recording(), id: expect.any(Number), fileName: `${rec.id}.webm`, transcript: null, transcriptMeta: null });
        expect(speaking.getRecording(rec.id)).toEqual(rec);
        expect(speaking.getRecording(999)).toBeNull();
      });

      it.each([
        ['audio/webm', 'webm'],
        ['audio/webm;codecs=opus', 'webm'],
        ['audio/ogg', 'ogg'],
        ['audio/mp4', 'm4a'],
      ])('uses the right extension for %s', (mimeType, ext) => {
        const { speaking } = use().adapters;
        expect(speaking.insertRecording(recording({ mimeType })).fileName).toMatch(new RegExp(`^\\d+\\.${ext}$`));
      });

      it('refuses a mime type that is not audio/webm, audio/ogg or audio/mp4', () => {
        const { speaking } = use().adapters;
        expect(() => speaking.insertRecording(recording({ mimeType: 'audio/wav' }))).toThrow();
        expect(speaking.countRecordings()).toBe(0);
      });

      it('gives every recording a distinct file name', () => {
        const { speaking } = use().adapters;
        const names = [1, 2, 3].map(() => speaking.insertRecording(recording()).fileName);
        expect(new Set(names).size).toBe(3);
      });

      it('lists by task and by exam session in creation order', () => {
        const { adapters } = use();
        const { speaking } = adapters;
        const exam = adapters.exams.createSession({ examId: 'mock-1', allowPause: false, currentPaper: 'speaking', papers: {}, startedAt: 1 });
        const a = speaking.insertRecording(recording({ createdAt: 300 }));
        const b = speaking.insertRecording(recording({ createdAt: 100 }));
        const c = speaking.insertRecording(recording({ taskId: 'speaking-p2-001', part: 2, examSessionId: exam.id, createdAt: 200 }));
        expect(speaking.listRecordings({ taskId: 'speaking-p1-001' }).map((r) => r.id)).toEqual([b.id, a.id]);
        expect(speaking.listRecordings({ examSessionId: exam.id }).map((r) => r.id)).toEqual([c.id]);
        expect(speaking.listRecordings({ taskId: 'speaking-p2-001', examSessionId: exam.id }).map((r) => r.id)).toEqual([c.id]);
        expect(speaking.listRecordings({}).map((r) => r.id)).toEqual([b.id, c.id, a.id]);
      });

      it('deletes a recording and totals sizes', () => {
        const { speaking } = use().adapters;
        const a = speaking.insertRecording(recording({ sizeBytes: 1500 }));
        const b = speaking.insertRecording(recording({ sizeBytes: 500 }));
        expect(speaking.countRecordings()).toBe(2);
        expect(speaking.totalRecordingBytes()).toBe(2000);
        expect(speaking.deleteRecording(a.id)).toBe(true);
        expect(speaking.deleteRecording(a.id)).toBe(false);
        expect(speaking.getRecording(a.id)).toBeNull();
        expect(speaking.countRecordings()).toBe(1);
        expect(speaking.totalRecordingBytes()).toBe(500);
        expect(speaking.getRecording(b.id)).not.toBeNull();
      });

      it('totals zero bytes when empty', () => {
        expect(use().adapters.speaking.totalRecordingBytes()).toBe(0);
      });

      it('does not reuse the id of a deleted recording', () => {
        const { speaking } = use().adapters;
        const a = speaking.insertRecording(recording());
        speaking.deleteRecording(a.id);
        expect(speaking.insertRecording(recording()).id).toBeGreaterThan(a.id);
      });
    });

    describe('assessments', () => {
      it('inserts and reads back a task assessment', () => {
        const { speaking } = use().adapters;
        const stored = speaking.insertAssessment(assessment({ notes: 'good' }));
        expect(stored).toEqual({ ...assessment({ notes: 'good' }), id: expect.any(Number) });
        expect(speaking.listAssessments({ taskId: 'speaking-p1-001' })).toEqual([stored]);
      });

      it('stores an exam assessment bound to its session', () => {
        const { adapters } = use();
        const exam = adapters.exams.createSession({ examId: 'mock-1', allowPause: false, currentPaper: 'speaking', papers: {}, startedAt: 1 });
        const stored = adapters.speaking.insertAssessment(assessment({ scope: 'exam', taskId: null, part: null, examSessionId: exam.id, rawTotal: 50 }));
        expect(adapters.speaking.listAssessments({ examSessionId: exam.id })).toEqual([stored]);
        expect(adapters.speaking.listAssessments({ taskId: 'speaking-p1-001' })).toEqual([]);
      });

      it('refuses a task assessment without task or an exam one without session', () => {
        const { speaking } = use().adapters;
        expect(() => speaking.insertAssessment(assessment({ taskId: null }))).toThrow();
        expect(() => speaking.insertAssessment(assessment({ scope: 'exam', taskId: null, examSessionId: null }))).toThrow();
      });

      it('refuses a raw total outside 0..60', () => {
        const { speaking } = use().adapters;
        expect(() => speaking.insertAssessment(assessment({ rawTotal: 61 }))).toThrow();
      });

      it('allows a single first assessment per task (unique index)', () => {
        const { speaking } = use().adapters;
        speaking.insertAssessment(assessment());
        expect(() => speaking.insertAssessment(assessment({ createdAt: 200 }))).toThrow();
        expect(() => speaking.insertAssessment(assessment({ createdAt: 200, isFirst: false }))).not.toThrow();
        expect(() => speaking.insertAssessment(assessment({ taskId: 'speaking-p2-001', part: 2 }))).not.toThrow();
      });

      it('knows whether a task already has its first assessment', () => {
        const { speaking } = use().adapters;
        expect(speaking.hasFirstAssessment('speaking-p1-001')).toBe(false);
        speaking.insertAssessment(assessment({ isFirst: false }));
        expect(speaking.hasFirstAssessment('speaking-p1-001')).toBe(false);
        speaking.insertAssessment(assessment({ createdAt: 200 }));
        expect(speaking.hasFirstAssessment('speaking-p1-001')).toBe(true);
        expect(speaking.hasFirstAssessment('speaking-p2-001')).toBe(false);
      });

      it('lists assessed parts without duplicates, ascending', () => {
        const { speaking } = use().adapters;
        expect(speaking.assessedParts()).toEqual([]);
        speaking.insertAssessment(assessment({ taskId: 'speaking-p3-001', part: 3 }));
        speaking.insertAssessment(assessment({ taskId: 'speaking-p1-001', part: 1 }));
        speaking.insertAssessment(assessment({ taskId: 'speaking-p1-002', part: 1 }));
        expect(speaking.assessedParts()).toEqual([1, 3]);
      });

      it('reports the last assessment day', () => {
        const { speaking } = use().adapters;
        expect(speaking.lastAssessmentDay()).toBeNull();
        speaking.insertAssessment(assessment({ dayKey: day(3) }));
        speaking.insertAssessment(assessment({ taskId: 'speaking-p2-001', part: 2, dayKey: day(7) }));
        speaking.insertAssessment(assessment({ taskId: 'speaking-p3-001', part: 3, dayKey: day(5) }));
        expect(speaking.lastAssessmentDay()).toBe(day(7));
      });

      it('lists first assessments of both scopes since a day', () => {
        const { adapters } = use();
        const { speaking } = adapters;
        const exam = adapters.exams.createSession({ examId: 'mock-1', allowPause: false, currentPaper: 'speaking', papers: {}, startedAt: 1 });
        speaking.insertAssessment(assessment({ createdAt: 100, dayKey: day(2) }));
        speaking.insertAssessment(assessment({ createdAt: 150, dayKey: day(3), isFirst: false }));
        speaking.insertAssessment(assessment({ scope: 'exam', taskId: null, part: null, examSessionId: exam.id, rawTotal: 40, createdAt: 300, dayKey: day(8) }));
        expect(speaking.listFirstAssessments()).toEqual([
          { scope: 'task', taskId: 'speaking-p1-001', examSessionId: null, createdAt: 100, dayKey: day(2), scores: scores(), rawTotal: 44 },
          { scope: 'exam', taskId: null, examSessionId: exam.id, createdAt: 300, dayKey: day(8), scores: scores(), rawTotal: 40 },
        ]);
        expect(speaking.listFirstAssessments({ sinceDay: day(5) }).map((a) => a.scope)).toEqual(['exam']);
      });
    });

    describe('transcripts', () => {
      const meta = (over = {}) => ({ lang: 'en-GB', engine: 'web-speech', edited: false, confidence: 0.91, wordCount: 5, savedAt: 777, ...over });

      it('saves the transcript and its metadata on the recording', () => {
        const { speaking } = use().adapters;
        const rec = speaking.insertRecording(recording());
        const saved = speaking.saveTranscript(rec.id, { text: 'I really like walking', meta: meta() });
        expect(saved).toEqual({ ...rec, transcript: 'I really like walking', transcriptMeta: meta() });
        expect(speaking.getRecording(rec.id)).toEqual(saved);
        expect(speaking.listRecordings({ taskId: rec.taskId })[0].transcript).toBe('I really like walking');
      });

      it('replaces an earlier transcript, including a manual one without confidence', () => {
        const { speaking } = use().adapters;
        const rec = speaking.insertRecording(recording());
        speaking.saveTranscript(rec.id, { text: 'first', meta: meta() });
        const saved = speaking.saveTranscript(rec.id, { text: 'second take', meta: meta({ engine: 'manual', edited: true, confidence: null, wordCount: 2, savedAt: 900 }) });
        expect(saved).toMatchObject({ transcript: 'second take', transcriptMeta: { engine: 'manual', edited: true, confidence: null, wordCount: 2, savedAt: 900 } });
      });

      it('returns null for an unknown recording', () => {
        expect(use().adapters.speaking.saveTranscript(999, { text: 'x', meta: meta() })).toBeNull();
      });

      it('does not touch the other recordings', () => {
        const { speaking } = use().adapters;
        const a = speaking.insertRecording(recording());
        const b = speaking.insertRecording(recording({ createdAt: 200 }));
        speaking.saveTranscript(a.id, { text: 'hello', meta: meta() });
        expect(speaking.getRecording(b.id)).toMatchObject({ transcript: null, transcriptMeta: null });
      });
    });

    describe('ai feedback', () => {
      const feedbackInput = (over = {}) => ({
        taskId: 'speaking-p1-001', recordingIds: [12, 13],
        transcripts: [{ recordingId: 12, promptIndex: 0, text: 'I like it', wordCount: 3 }, { recordingId: 13, promptIndex: 1, text: 'Maybe later', wordCount: 2 }],
        feedback: { overallEs: 'Bien', tipsEs: ['a', 'b'] }, model: 'claude-opus-5-5', createdAt: 1000, dayKey: day(3), ...over,
      });

      it('stores a review and reads it back with its id', () => {
        const { speaking } = use().adapters;
        const stored = speaking.insertAiFeedback(feedbackInput());
        expect(stored).toEqual({ ...feedbackInput(), id: expect.any(Number) });
        expect(speaking.listAiFeedback({ taskId: 'speaking-p1-001' })).toEqual([stored]);
      });

      it('lists the newest first and only for the given task', () => {
        const { speaking } = use().adapters;
        const old = speaking.insertAiFeedback(feedbackInput({ createdAt: 100 }));
        const recent = speaking.insertAiFeedback(feedbackInput({ createdAt: 300 }));
        const tie = speaking.insertAiFeedback(feedbackInput({ createdAt: 300 }));
        speaking.insertAiFeedback(feedbackInput({ taskId: 'speaking-p2-001' }));
        expect(speaking.listAiFeedback({ taskId: 'speaking-p1-001' }).map((f) => f.id)).toEqual([tie.id, recent.id, old.id]);
        expect(speaking.listAiFeedback({ taskId: 'speaking-p4-001' })).toEqual([]);
      });

      it('keeps the transcripts exactly as they were sent', () => {
        const { speaking } = use().adapters;
        const stored = speaking.insertAiFeedback(feedbackInput());
        speaking.deleteRecording(12);
        expect(speaking.listAiFeedback({ taskId: 'speaking-p1-001' })[0].transcripts).toEqual(stored.transcripts);
      });
    });
  });
}
