import { describe, expect, it } from 'vitest';
import { contractSuite } from './support.js';

const DAY = 24 * 60 * 60 * 1000;
// 2026-10-10 12:00 local time: far from midnight so the local day is the same in any zone.
const NOON = new Date(2026, 9, 10, 12, 0, 0).getTime();

const papers = () => ({ rue: { status: 'in_progress', timer: { remainingMs: 4_500_000, endsAt: null, lastTickAt: 1 } }, writing: { status: 'pending' } });
const newSession = (over = {}) => ({ examId: 'mock-1', allowPause: true, currentPaper: 'rue', papers: papers(), startedAt: NOON, ...over });
const result = (sessionId, paper, over = {}) => ({
  sessionId, paper, status: 'scored', components: { reading: { raw: 30, max: 42, scale: 169 } }, breakdown: [{ part: 1, type: 'rue.p1', score: 6, max: 8 }], completedAt: NOON + 1000, ...over,
});

const complete = (exams, id, finishedAt, overallScale, grade = 'B') => exams.updateSession(id, { status: 'completed', finishedAt, overallScale, grade });

/** Contract of ExamRepository (adapters.exams). */
export function runExamsContract(label, makeAdapters) {
  contractSuite(`ExamRepository contract: ${label}`, makeAdapters, (use) => {
    describe('sessions', () => {
      it('creates an in-progress session and reads it back', () => {
        const { exams } = use().adapters;
        const session = exams.createSession(newSession());
        expect(session).toEqual({
          id: expect.any(Number), examId: 'mock-1', allowPause: true, currentPaper: 'rue', papers: papers(), startedAt: NOON,
          status: 'in_progress', finishedAt: null, overallScale: null, grade: null,
        });
        expect(exams.getSession(session.id)).toEqual(session);
        expect(exams.getSession(999)).toBeNull();
      });

      it('allows a single in-progress session per exam', () => {
        const { exams } = use().adapters;
        const first = exams.createSession(newSession());
        expect(() => exams.createSession(newSession())).toThrow();
        expect(exams.createSession(newSession({ examId: 'mock-2' })).examId).toBe('mock-2');
        exams.updateSession(first.id, { status: 'abandoned', finishedAt: NOON + 5 });
        expect(() => exams.createSession(newSession())).not.toThrow();
      });

      it('finds the session in progress of an exam', () => {
        const { exams } = use().adapters;
        expect(exams.findInProgress('mock-1')).toBeNull();
        const session = exams.createSession(newSession());
        expect(exams.findInProgress('mock-1')).toEqual(session);
        complete(exams, session.id, NOON + 10, 160);
        expect(exams.findInProgress('mock-1')).toBeNull();
      });

      it('updates fields, including the nested papers state', () => {
        const { exams } = use().adapters;
        const session = exams.createSession(newSession());
        const nextPapers = { ...papers(), writing: { status: 'in_progress', part2TaskId: 'writing-p2-001' } };
        const updated = exams.updateSession(session.id, { currentPaper: 'writing', papers: nextPapers, allowPause: false });
        expect(updated).toMatchObject({ id: session.id, currentPaper: 'writing', papers: nextPapers, allowPause: false, status: 'in_progress' });
        expect(exams.updateSession(session.id, { currentPaper: null }).currentPaper).toBeNull();
      });

      it('throws NOT_FOUND when updating a session that does not exist', () => {
        let code = null;
        try {
          use().adapters.exams.updateSession(999, { status: 'abandoned' });
        } catch (error) {
          code = error.code;
        }
        expect(code).toBe('NOT_FOUND');
      });

      it('lists sessions newest first, filtered by exam and status', () => {
        const { exams } = use().adapters;
        const a = exams.createSession(newSession({ startedAt: NOON }));
        complete(exams, a.id, NOON + 1, 150);
        const b = exams.createSession(newSession({ startedAt: NOON + DAY }));
        const c = exams.createSession(newSession({ examId: 'mock-2', startedAt: NOON + 2 * DAY }));
        expect(exams.listSessions().map((s) => s.id)).toEqual([c.id, b.id, a.id]);
        expect(exams.listSessions({ examId: 'mock-1' }).map((s) => s.id)).toEqual([b.id, a.id]);
        expect(exams.listSessions({ status: 'completed' }).map((s) => s.id)).toEqual([a.id]);
        expect(exams.listSessions({ examId: 'mock-2', status: 'completed' })).toEqual([]);
      });
    });

    describe('answers', () => {
      it('saves answers and overwrites them by question', () => {
        const { exams } = use().adapters;
        const { id } = exams.createSession(newSession());
        expect(exams.getAnswers(id)).toEqual({});
        expect(exams.upsertAnswers(id, [{ questionId: 'q.1', response: { choice: 2 } }, { questionId: 'q.2', response: { text: 'despite' } }], 100)).toBe(2);
        expect(exams.upsertAnswers(id, [{ questionId: 'q.1', response: { choice: 0 } }], 200)).toBe(1);
        expect(exams.getAnswers(id)).toEqual({ 'q.1': { choice: 0 }, 'q.2': { text: 'despite' } });
      });

      it('keeps answers apart per session and rolls back a failing batch', () => {
        const { exams } = use().adapters;
        const a = exams.createSession(newSession());
        const b = exams.createSession(newSession({ examId: 'mock-2' }));
        exams.upsertAnswers(a.id, [{ questionId: 'q.1', response: { choice: 1 } }], 1);
        exams.upsertAnswers(b.id, [{ questionId: 'q.1', response: { choice: 3 } }], 1);
        expect(exams.getAnswers(a.id)['q.1']).toEqual({ choice: 1 });
        expect(exams.getAnswers(b.id)['q.1']).toEqual({ choice: 3 });
        expect(() => exams.upsertAnswers(999, [{ questionId: 'q.9', response: { choice: 0 } }], 1)).toThrow();
        expect(exams.getAnswers(999)).toEqual({});
      });

      it('saves nothing for an empty batch', () => {
        const { exams } = use().adapters;
        const { id } = exams.createSession(newSession());
        expect(exams.upsertAnswers(id, [], 1)).toBe(0);
      });
    });

    describe('paper results', () => {
      it('saves a result and replaces it for the same paper', () => {
        const { exams } = use().adapters;
        const { id } = exams.createSession(newSession());
        exams.savePaperResult(result(id, 'rue'));
        exams.savePaperResult(result(id, 'listening', { status: 'awaiting_self_assessment', components: {}, breakdown: [], completedAt: NOON + 2000 }));
        exams.savePaperResult(result(id, 'rue', { components: { reading: { raw: 35, max: 42, scale: 180 } } }));
        const list = exams.listPaperResults(id);
        expect(list.map((r) => r.paper)).toEqual(['rue', 'listening']);
        expect(list[0]).toEqual(result(id, 'rue', { components: { reading: { raw: 35, max: 42, scale: 180 } } }));
        expect(list[1].status).toBe('awaiting_self_assessment');
        expect(exams.listPaperResults(999)).toEqual([]);
      });

      it('refuses a result with an unknown paper or status', () => {
        const { exams } = use().adapters;
        const { id } = exams.createSession(newSession());
        expect(() => exams.savePaperResult(result(id, 'reading'))).toThrow();
        expect(() => exams.savePaperResult(result(id, 'rue', { status: 'done' }))).toThrow();
      });
    });

    describe('statistics', () => {
      it('is empty without completed exams', () => {
        const { exams } = use().adapters;
        exams.createSession(newSession());
        expect(exams.countCompleted()).toBe(0);
        expect(exams.bestOverall()).toBeNull();
        expect(exams.lastCompletedDay()).toBeNull();
        expect(exams.firstCompletedByExam()).toEqual([]);
      });

      it('counts completed sessions, the best overall score and the last completion day', () => {
        const { exams } = use().adapters;
        const a = exams.createSession(newSession({ examId: 'mock-1' }));
        const b = exams.createSession(newSession({ examId: 'mock-2' }));
        const c = exams.createSession(newSession({ examId: 'mock-3' }));
        complete(exams, a.id, NOON, 150);
        complete(exams, b.id, NOON + 3 * DAY, 172);
        exams.updateSession(c.id, { status: 'abandoned', finishedAt: NOON + 9 * DAY });
        expect(exams.countCompleted()).toBe(2);
        expect(exams.bestOverall()).toBe(172);
        expect(exams.lastCompletedDay()).toBe('2026-10-13');
      });

      it('reports the first completion of each exam', () => {
        const { exams } = use().adapters;
        const first = exams.createSession(newSession({ examId: 'mock-1' }));
        complete(exams, first.id, NOON + DAY, 140);
        const again = exams.createSession(newSession({ examId: 'mock-1' }));
        complete(exams, again.id, NOON + 5 * DAY, 170);
        const other = exams.createSession(newSession({ examId: 'mock-2' }));
        complete(exams, other.id, NOON + 2 * DAY, 160);
        expect(exams.firstCompletedByExam()).toEqual([
          { examId: 'mock-1', finishedAt: NOON + DAY, overall: 140 },
          { examId: 'mock-2', finishedAt: NOON + 2 * DAY, overall: 160 },
        ]);
      });
    });
  });
}

/** Contract of MigrationRepository (adapters.migration). */
export function runMigrationContract(label, makeAdapters) {
  contractSuite(`MigrationRepository contract: ${label}`, makeAdapters, (use) => {
    it('has no import at first', () => {
      expect(use().adapters.migration.getImport('b2prep_state_v2')).toBeNull();
    });

    it('saves an import and reads it back', () => {
      const { migration } = use().adapters;
      const record = { sourceKey: 'b2prep_state_v2', importedAt: 1234, summary: { days: 12, examDate: '2027-03-01', nested: { ok: [1, 2] } }, rawSnapshot: '{"examDate":"2027-03-01"}' };
      migration.saveImport(record);
      expect(migration.getImport('b2prep_state_v2')).toEqual(record);
      expect(migration.getImport('other')).toBeNull();
    });

    it('replaces a previous import of the same source', () => {
      const { migration } = use().adapters;
      migration.saveImport({ sourceKey: 'b2prep_state_v2', importedAt: 1, summary: { v: 1 }, rawSnapshot: 'a' });
      migration.saveImport({ sourceKey: 'b2prep_state_v2', importedAt: 2, summary: { v: 2 }, rawSnapshot: 'b' });
      expect(migration.getImport('b2prep_state_v2')).toEqual({ sourceKey: 'b2prep_state_v2', importedAt: 2, summary: { v: 2 }, rawSnapshot: 'b' });
    });
  });
}
