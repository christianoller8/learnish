import { describe, expect, it } from 'vitest';
import { contractSuite, day } from './support.js';

const draft = (over = {}) => ({ taskId: 'writing-p1-001', genre: 'essay', examSessionId: null, status: 'draft', text: '', createdAt: 1000, ...over });

/** Creates a submitted submission, optionally marked as the first one of its task. */
const submitted = (writing, over = {}, patch = {}) => {
  const record = writing.create(draft({ status: 'draft', text: 'one two three', ...over }));
  return writing.update(record.id, {
    status: 'submitted', submittedAt: 5000, submittedDay: day(2), isFirstSubmission: false, ...patch,
  });
};

const codeOf = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.code;
  }
  return null;
};

const openExam = (adapters, examId = 'mock-1') => adapters.exams.createSession({ examId, allowPause: false, currentPaper: 'writing', papers: {}, startedAt: 1 });

/** Contract of WritingRepository (adapters.writing). */
export function runWritingContract(label, makeAdapters) {
  contractSuite(`WritingRepository contract: ${label}`, makeAdapters, (use) => {
    describe('submissions', () => {
      it('creates a draft with computed fields', () => {
        const { writing } = use().adapters;
        const record = writing.create(draft({ text: 'Hello brave new world' }));
        expect(record).toEqual({
          id: expect.any(Number), taskId: 'writing-p1-001', genre: 'essay', examSessionId: null, status: 'draft', text: 'Hello brave new world',
          createdAt: 1000, wordCount: 4, version: 1, isFirstSubmission: false, selfScores: null, selfTotal: null, aiStatus: 'none',
          aiFeedback: null, aiModel: null, aiErrorCode: null, updatedAt: 1000, submittedAt: null, submittedDay: null,
        });
        expect(writing.get(record.id)).toEqual(record);
        expect(writing.get(999)).toBeNull();
      });

      it('updates text and recounts words, bumping the version', () => {
        const { writing } = use().adapters;
        const record = writing.create(draft({ text: 'one' }));
        const updated = writing.update(record.id, { text: 'one two three four', updatedAt: 2000 });
        expect(updated).toMatchObject({ text: 'one two three four', wordCount: 4, version: 2, updatedAt: 2000 });
        expect(writing.update(record.id, { text: 'x' }, 2).version).toBe(3);
      });

      it('stamps updatedAt from the clock when the patch has none', () => {
        const { adapters, clock } = use();
        const record = adapters.writing.create(draft());
        expect(adapters.writing.update(record.id, { text: 'a' }).updatedAt).toBe(clock.now());
      });

      it('throws STALE_DRAFT when the expected version does not match', () => {
        const { writing } = use().adapters;
        const record = writing.create(draft());
        writing.update(record.id, { text: 'new' });
        expect(codeOf(() => writing.update(record.id, { text: 'old tab' }, 1))).toBe('STALE_DRAFT');
        expect(writing.get(record.id).text).toBe('new');
      });

      it('throws NOT_FOUND when updating a submission that does not exist', () => {
        expect(codeOf(() => use().adapters.writing.update(999, { text: 'x' }))).toBe('NOT_FOUND');
      });

      it('stores self scores and the AI feedback as structured data', () => {
        const { writing } = use().adapters;
        const record = writing.create(draft());
        const scores = { content: 4, communicativeAchievement: 4, organisation: 3, language: 4 };
        const feedback = { overallEs: 'Bien', corrections: [{ original: 'a', corrected: 'b' }], nested: { ok: true } };
        const updated = writing.update(record.id, { selfScores: scores, selfTotal: 15, aiStatus: 'done', aiFeedback: feedback, aiModel: 'claude-opus-5-5' });
        expect(updated).toMatchObject({ selfScores: scores, selfTotal: 15, aiStatus: 'done', aiFeedback: feedback, aiModel: 'claude-opus-5-5', aiErrorCode: null });
        expect(writing.update(record.id, { aiStatus: 'error', aiErrorCode: 'AI_BILLING', aiFeedback: null }).aiFeedback).toBeNull();
      });

      it('allows only one first submission per task (unique index)', () => {
        const { writing } = use().adapters;
        submitted(writing, {}, { isFirstSubmission: true });
        const other = writing.create(draft({ text: 'again' }));
        expect(() => writing.update(other.id, { status: 'submitted', isFirstSubmission: true })).toThrow();
        expect(() => writing.update(other.id, { status: 'submitted', isFirstSubmission: false })).not.toThrow();
        const elsewhere = writing.create(draft({ taskId: 'writing-p2-001', genre: 'article' }));
        expect(() => writing.update(elsewhere.id, { isFirstSubmission: true })).not.toThrow();
      });

      it('rejects a genre or status outside the allowed values', () => {
        const { writing } = use().adapters;
        expect(() => writing.create(draft({ genre: 'story' }))).toThrow();
        const record = writing.create(draft());
        expect(() => writing.update(record.id, { status: 'archived' })).toThrow();
      });
    });

    describe('finding and listing', () => {
      it('finds the open draft of a task, scoped by exam session', () => {
        const { adapters } = use();
        const { writing } = adapters;
        const exam = openExam(adapters);
        const standalone = writing.create(draft());
        const inExam = writing.create(draft({ examSessionId: exam.id }));
        const done = writing.create(draft());
        writing.update(done.id, { status: 'submitted', submittedAt: 1, submittedDay: day(1) });
        expect(writing.findDraft('writing-p1-001', null).id).toBe(standalone.id);
        expect(writing.findDraft('writing-p1-001', exam.id).id).toBe(inExam.id);
        expect(writing.findDraft('writing-p2-001', null)).toBeNull();
      });

      it('lists by task in creation order, drafts included', () => {
        const { writing } = use().adapters;
        const a = writing.create(draft({ createdAt: 100 }));
        writing.create(draft({ taskId: 'writing-p2-001', genre: 'email', createdAt: 150 }));
        const b = writing.create(draft({ createdAt: 200 }));
        expect(writing.listByTask('writing-p1-001').map((r) => r.id)).toEqual([a.id, b.id]);
        expect(writing.listByTask('nope')).toEqual([]);
      });

      it('lists only submitted work as recent, newest first', () => {
        const { writing } = use().adapters;
        const old = submitted(writing, {}, { submittedAt: 100, submittedDay: day(1) });
        const recent = submitted(writing, { taskId: 'writing-p2-001', genre: 'email' }, { submittedAt: 300, submittedDay: day(3) });
        writing.create(draft({ taskId: 'writing-p2-002', genre: 'report' }));
        expect(writing.listRecent(10).map((r) => r.id)).toEqual([recent.id, old.id]);
        expect(writing.listRecent(1)).toHaveLength(1);
      });

      it('lists the work of an exam session, drafts included', () => {
        const { adapters } = use();
        const { writing } = adapters;
        const exam = openExam(adapters);
        const other = openExam(adapters, 'mock-2');
        const first = writing.create(draft({ examSessionId: exam.id }));
        const second = writing.create(draft({ taskId: 'writing-p2-001', genre: 'article', examSessionId: exam.id }));
        writing.create(draft({ examSessionId: other.id }));
        expect(writing.listByExamSession(exam.id).map((r) => r.id)).toEqual([first.id, second.id]);
        expect(writing.listByExamSession(999)).toEqual([]);
      });
    });

    describe('statistics', () => {
      it('knows what was submitted and when', () => {
        const { writing } = use().adapters;
        expect(writing.hasSubmitted('writing-p1-001')).toBe(false);
        expect(writing.countSubmitted()).toBe(0);
        expect(writing.lastSubmittedDay()).toBeNull();
        writing.create(draft());
        expect(writing.hasSubmitted('writing-p1-001')).toBe(false);
        submitted(writing, {}, { submittedDay: day(2) });
        submitted(writing, { taskId: 'writing-p2-001', genre: 'article' }, { submittedDay: day(6) });
        submitted(writing, { taskId: 'writing-p2-001', genre: 'article' }, { submittedDay: day(4) });
        expect(writing.hasSubmitted('writing-p1-001')).toBe(true);
        expect(writing.hasSubmitted('writing-p2-002')).toBe(false);
        expect(writing.countSubmitted()).toBe(3);
        expect(writing.lastSubmittedDay()).toBe(day(6));
      });

      it('lists the genre of the first submission of each task', () => {
        const { writing } = use().adapters;
        submitted(writing, {}, { isFirstSubmission: true, submittedAt: 100 });
        submitted(writing, {}, { submittedAt: 200 }); // a repetition
        submitted(writing, { taskId: 'writing-p2-001', genre: 'review' }, { isFirstSubmission: true, submittedAt: 300 });
        submitted(writing, { taskId: 'writing-p2-002', genre: 'review' }, { isFirstSubmission: true, submittedAt: 400 });
        expect(writing.submittedGenres()).toEqual(['essay', 'review', 'review']);
      });

      it('lists first submissions since a day with their self assessment', () => {
        const { writing } = use().adapters;
        const scores = { content: 3, communicativeAchievement: 3, organisation: 3, language: 3 };
        submitted(writing, {}, { isFirstSubmission: true, submittedAt: 100, submittedDay: day(2), selfScores: scores, selfTotal: 12 });
        submitted(writing, { taskId: 'writing-p2-001', genre: 'email' }, { isFirstSubmission: true, submittedAt: 200, submittedDay: day(8) });
        submitted(writing, {}, { submittedAt: 300, submittedDay: day(9) }); // not a first submission
        expect(writing.listFirstSubmissions()).toEqual([
          { taskId: 'writing-p1-001', genre: 'essay', submittedAt: 100, submittedDay: day(2), selfScores: scores, selfTotal: 12 },
          { taskId: 'writing-p2-001', genre: 'email', submittedAt: 200, submittedDay: day(8), selfScores: null, selfTotal: null },
        ]);
        expect(writing.listFirstSubmissions({ sinceDay: day(5) }).map((r) => r.taskId)).toEqual(['writing-p2-001']);
      });
    });

    describe('AI requests', () => {
      it('records a request and finishes it', () => {
        const { writing } = use().adapters;
        const sub = writing.create(draft());
        const id = writing.insertAiRequest({ submissionId: sub.id, requestedAt: 100, dayKey: day(1), model: 'claude-opus-5-5', status: 'pending' });
        expect(id).toBeGreaterThan(0);
        expect(() => writing.finishAiRequest(id, { status: 'ok', inputTokens: 2500, outputTokens: 4000, finishedAt: 200 })).not.toThrow();
        const failed = writing.insertAiRequest({ submissionId: sub.id, requestedAt: 300, dayKey: day(1), model: 'claude-opus-5-5', status: 'pending' });
        expect(() => writing.finishAiRequest(failed, { status: 'error', errorCode: 'AI_BILLING', finishedAt: 400 })).not.toThrow();
      });

      it('counts the requests of a day', () => {
        const { writing } = use().adapters;
        const sub = writing.create(draft());
        const ask = (dayKey) => writing.insertAiRequest({ submissionId: sub.id, requestedAt: 1, dayKey, model: 'm', status: 'pending' });
        expect(writing.countAiRequestsForDay(day(1))).toBe(0);
        ask(day(1));
        ask(day(1));
        ask(day(2));
        expect(writing.countAiRequestsForDay(day(1))).toBe(2);
        expect(writing.countAiRequestsForDay(day(2))).toBe(1);
      });

      it('sums the tokens of the requests that finished ok on a day', () => {
        const { writing } = use().adapters;
        const sub = writing.create(draft());
        const ask = (dayKey) => writing.insertAiRequest({ submissionId: sub.id, requestedAt: 1, dayKey, model: 'm', status: 'pending' });
        expect(writing.aiTokensForDay(day(1))).toEqual({ inputTokens: 0, outputTokens: 0 });
        writing.finishAiRequest(ask(day(1)), { status: 'ok', inputTokens: 2500, outputTokens: 4000, finishedAt: 2 });
        writing.finishAiRequest(ask(day(1)), { status: 'ok', inputTokens: 500, outputTokens: 1000, finishedAt: 3 });
        writing.finishAiRequest(ask(day(1)), { status: 'error', errorCode: 'AI_BILLING', finishedAt: 4 });
        ask(day(1)); // still pending
        writing.finishAiRequest(ask(day(2)), { status: 'ok', inputTokens: 9, outputTokens: 9, finishedAt: 5 });
        expect(writing.aiTokensForDay(day(1))).toEqual({ inputTokens: 3000, outputTokens: 5000 });
      });

      it('expires pending AI work older than the cutoff', () => {
        const { writing } = use().adapters;
        const old = writing.create(draft());
        const fresh = writing.create(draft({ taskId: 'writing-p2-001', genre: 'article' }));
        const oldRequest = writing.insertAiRequest({ submissionId: old.id, requestedAt: 100, dayKey: day(1), model: 'm', status: 'pending' });
        writing.insertAiRequest({ submissionId: fresh.id, requestedAt: 900, dayKey: day(1), model: 'm', status: 'pending' });
        writing.update(old.id, { aiStatus: 'pending', updatedAt: 100 });
        writing.update(fresh.id, { aiStatus: 'pending', updatedAt: 900 });
        expect(writing.expirePendingAi({ olderThan: 500, errorCode: 'AI_UNAVAILABLE', finishedAt: 1000 })).toBe(1);
        expect(writing.get(old.id)).toMatchObject({ aiStatus: 'error', aiErrorCode: 'AI_UNAVAILABLE' });
        expect(writing.get(fresh.id).aiStatus).toBe('pending');
        expect(() => writing.finishAiRequest(oldRequest, { status: 'error', finishedAt: 1 })).not.toThrow();
        expect(writing.expirePendingAi({ olderThan: Number.MAX_SAFE_INTEGER, errorCode: 'AI_UNAVAILABLE', finishedAt: 2000 })).toBe(1);
        expect(writing.get(fresh.id).aiStatus).toBe('error');
        expect(writing.expirePendingAi({ olderThan: Number.MAX_SAFE_INTEGER, errorCode: 'AI_UNAVAILABLE', finishedAt: 3000 })).toBe(0);
      });

      it('refuses a request for a submission that does not exist', () => {
        expect(() => use().adapters.writing.insertAiRequest({ submissionId: 999, requestedAt: 1, dayKey: day(1), model: 'm', status: 'pending' })).toThrow();
      });
    });
  });
}
