import { describe, expect, it } from 'vitest';
import { contractSuite } from './support.js';

const MONDAY = '2026-10-05';
const items = () => [
  { slot: 1, kind: 'answers', target: 40, params: {}, xp: 30 },
  { slot: 2, kind: 'component', target: 15, params: { component: 'listening' }, xp: 25 },
  { slot: 3, kind: 'vocab', target: 30, params: { deck: 'phrasal-verbs' }, xp: 20 },
];

const T0 = Date.UTC(2026, 9, 6, 10, 0, 0);

/** One answered question of a fixture task, in its own session. */
const answer = (adapters, questionId, over = {}) => {
  const question = adapters.content.getQuestion(questionId);
  const task = adapters.content.getTask(question.taskId);
  const sessionId = adapters.attempts.createSession({ taskId: task.id, mode: 'practice', examSessionId: null, questionCount: 1, startedAt: T0 });
  adapters.attempts.insertAttempt({
    questionId, sessionId, taskId: task.id, taskType: task.type, component: question.component, mode: 'practice',
    response: { choice: 0 }, score: 0, maxScore: question.marks, isCorrect: false, isFirstAttempt: true, answeredAt: T0, dayKey: '2026-10-06', ...over,
  });
};

const review = (adapters, kind, refId, dayKey) => {
  const card = adapters.srs.upsert({ kind, refId, box: 1, dueDay: dayKey, createdAt: 1, createdDay: dayKey });
  adapters.srs.insertReview({ cardId: card.id, kind, grade: 'good', boxBefore: 1, boxAfter: 2, reviewedAt: 10, dayKey });
};

const submit = (adapters, taskId, text, dayKey) => {
  const record = adapters.writing.create({ taskId, genre: 'essay', examSessionId: null, status: 'draft', text, createdAt: 1 });
  adapters.writing.update(record.id, { status: 'submitted', submittedAt: 2, submittedDay: dayKey });
};

const assess = (adapters, taskId, dayKey, isFirst = true) => adapters.speaking.insertAssessment({
  scope: 'task', taskId, part: 1, examSessionId: null,
  scores: { grammarVocabulary: 3, discourseManagement: 3, pronunciation: 3, interactiveCommunication: 3, globalAchievement: 3 },
  rawTotal: 36, isFirst, notes: '', createdAt: 5, dayKey,
});

const xpEvent = (adapters, source, dayKey, key) => adapters.xp.insert({ source, amount: 10, refType: null, refId: null, idempotencyKey: key, occurredAt: 1, dayKey });

/** Contract of ChallengeRepository (adapters.challenges). */
export function runChallengesContract(label, makeAdapters) {
  contractSuite(`ChallengeRepository contract: ${label}`, makeAdapters, (use) => {
    describe('weeks', () => {
      it('is empty before the week is created', () => {
        const { challenges } = use().adapters;
        expect(challenges.getWeek(MONDAY)).toEqual([]);
        expect(challenges.listWeeks(10)).toEqual([]);
      });

      it('creates the three challenges once and returns them by slot', () => {
        const { challenges } = use().adapters;
        expect(challenges.createWeek(MONDAY, [...items()].reverse(), 500)).toBe(true);
        expect(challenges.getWeek(MONDAY)).toEqual([
          { weekStart: MONDAY, slot: 1, kind: 'answers', target: 40, params: {}, xp: 30, createdAt: 500, completedAt: null },
          { weekStart: MONDAY, slot: 2, kind: 'component', target: 15, params: { component: 'listening' }, xp: 25, createdAt: 500, completedAt: null },
          { weekStart: MONDAY, slot: 3, kind: 'vocab', target: 30, params: { deck: 'phrasal-verbs' }, xp: 20, createdAt: 500, completedAt: null },
        ]);
      });

      it('never overwrites an existing week', () => {
        const { challenges } = use().adapters;
        challenges.createWeek(MONDAY, items(), 500);
        expect(challenges.createWeek(MONDAY, [{ slot: 1, kind: 'other', target: 1, params: {}, xp: 1 }], 600)).toBe(false);
        expect(challenges.getWeek(MONDAY)).toHaveLength(3);
        expect(challenges.getWeek(MONDAY)[0]).toMatchObject({ kind: 'answers', createdAt: 500 });
      });

      it('keeps weeks apart', () => {
        const { challenges } = use().adapters;
        challenges.createWeek(MONDAY, items(), 500);
        expect(challenges.createWeek('2026-10-12', items(), 700)).toBe(true);
        expect(challenges.getWeek('2026-10-12')).toHaveLength(3);
      });

      it('is all-or-nothing when an item is invalid', () => {
        const { challenges } = use().adapters;
        expect(() => challenges.createWeek(MONDAY, [items()[0], { slot: 4, kind: 'x', target: 1, params: {}, xp: 1 }], 1)).toThrow();
        expect(challenges.getWeek(MONDAY)).toEqual([]);
        expect(() => challenges.createWeek(MONDAY, [{ ...items()[0], target: 0 }], 1)).toThrow();
      });
    });

    describe('completing', () => {
      it('completes a challenge only once', () => {
        const { challenges } = use().adapters;
        challenges.createWeek(MONDAY, items(), 500);
        expect(challenges.complete(MONDAY, 2, 900)).toBe(true);
        expect(challenges.complete(MONDAY, 2, 950)).toBe(false);
        expect(challenges.getWeek(MONDAY)[1].completedAt).toBe(900);
        expect(challenges.getWeek(MONDAY)[0].completedAt).toBeNull();
      });

      it('returns false for a challenge that does not exist', () => {
        const { challenges } = use().adapters;
        expect(challenges.complete(MONDAY, 1, 1)).toBe(false);
      });
    });

    describe('history', () => {
      it('summarises each week, newest first, adding up the xp of the completed ones', () => {
        const { challenges } = use().adapters;
        challenges.createWeek('2026-09-28', items(), 1);
        challenges.createWeek(MONDAY, items(), 2);
        challenges.complete('2026-09-28', 1, 3);
        challenges.complete('2026-09-28', 3, 3);
        challenges.complete(MONDAY, 2, 4);
        expect(challenges.listWeeks(10)).toEqual([
          { weekStart: MONDAY, total: 3, completed: 1, xp: 25 },
          { weekStart: '2026-09-28', total: 3, completed: 2, xp: 50 },
        ]);
        expect(challenges.listWeeks(1)).toEqual([{ weekStart: MONDAY, total: 3, completed: 1, xp: 25 }]);
      });
    });

    describe('weekActivity', () => {
      const EMPTY = {
        answers: 0, answersByComponent: { reading: 0, 'use-of-english': 0, listening: 0 }, errorReviews: 0, vocabReviews: 0,
        writingSubmitted: 0, speakingAssessed: 0, mockPapers: 0, minitestsPassed: 0,
      };

      it('is all zeros without activity', () => {
        expect(use().adapters.challenges.weekActivity(MONDAY, '2026-10-11')).toEqual(EMPTY);
      });

      it('counts answers by component, first attempts or not', () => {
        const { adapters } = use();
        answer(adapters, 'rue-p2-001.1'); // use of english
        answer(adapters, 'rue-p2-001.2', { isFirstAttempt: false });
        answer(adapters, 'rue-p5-001.1'); // reading
        answer(adapters, 'listening-p1-001.1');
        const activity = adapters.challenges.weekActivity(MONDAY, '2026-10-11');
        expect(activity.answers).toBe(4);
        expect(activity.answersByComponent).toEqual({ reading: 1, 'use-of-english': 2, listening: 1 });
      });

      it('includes both end days and leaves the others out', () => {
        const { adapters } = use();
        answer(adapters, 'rue-p2-001.1', { dayKey: '2026-10-05' });
        answer(adapters, 'rue-p2-001.2', { dayKey: '2026-10-11' });
        answer(adapters, 'rue-p2-001.3', { dayKey: '2026-10-04' });
        answer(adapters, 'rue-p2-001.4', { dayKey: '2026-10-12' });
        expect(adapters.challenges.weekActivity(MONDAY, '2026-10-11').answers).toBe(2);
      });

      it('counts error and vocabulary reviews apart', () => {
        const { adapters } = use();
        review(adapters, 'error', 'rue-p2-001.1', '2026-10-06');
        review(adapters, 'error', 'rue-p2-001.2', '2026-10-07');
        review(adapters, 'vocab', 'pv-1', '2026-10-07');
        review(adapters, 'vocab', 'pv-2', '2026-10-20');
        const activity = adapters.challenges.weekActivity(MONDAY, '2026-10-11');
        expect(activity.errorReviews).toBe(2);
        expect(activity.vocabReviews).toBe(1);
      });

      it('counts submitted writings with words, not drafts or empty ones', () => {
        const { adapters } = use();
        submit(adapters, 'writing-p1-001', 'one two three', '2026-10-08');
        submit(adapters, 'writing-p2-001', '', '2026-10-08');
        submit(adapters, 'writing-p2-001', 'late', '2026-10-15');
        adapters.writing.create({ taskId: 'writing-p1-001', genre: 'essay', examSessionId: null, status: 'draft', text: 'draft words', createdAt: 1 });
        expect(adapters.challenges.weekActivity(MONDAY, '2026-10-11').writingSubmitted).toBe(1);
      });

      it('counts speaking self-assessments of the week', () => {
        const { adapters } = use();
        assess(adapters, 'speaking-p1-001', '2026-10-09');
        assess(adapters, 'speaking-p1-001', '2026-10-10', false);
        assess(adapters, 'speaking-p2-001', '2026-10-30');
        expect(adapters.challenges.weekActivity(MONDAY, '2026-10-11').speakingAssessed).toBe(2);
      });

      it('counts mock papers and passed mini-tests from the xp log', () => {
        const { adapters } = use();
        xpEvent(adapters, 'mock_paper', '2026-10-07', 'p1');
        xpEvent(adapters, 'mock_paper', '2026-10-08', 'p2');
        xpEvent(adapters, 'mock_paper', '2026-10-21', 'p3');
        xpEvent(adapters, 'minitest_pass', '2026-10-09', 'm1');
        xpEvent(adapters, 'question_first', '2026-10-09', 'q1');
        const activity = adapters.challenges.weekActivity(MONDAY, '2026-10-11');
        expect(activity.mockPapers).toBe(2);
        expect(activity.minitestsPassed).toBe(1);
      });
    });
  });
}
