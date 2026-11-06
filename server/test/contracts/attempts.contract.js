import { describe, expect, it } from 'vitest';
import { contractSuite, day, emptyBundle } from './support.js';

const T0 = Date.UTC(2026, 9, 1, 10, 0, 0);
const MIN = 60_000;

/** Opens a session and returns its id. */
const openSession = (adapters, taskId, over = {}) => {
  const task = adapters.content.getTask(taskId);
  return adapters.attempts.createSession({
    taskId, mode: 'practice', examSessionId: null, questionCount: task.questionIds.length, startedAt: T0, ...over,
  });
};

/** NewAttempt for a fixture question. */
const attemptFor = (adapters, sessionId, questionId, over = {}) => {
  const question = adapters.content.getQuestion(questionId);
  const task = adapters.content.getTask(question.taskId);
  return {
    questionId, sessionId, taskId: task.id, taskType: task.type, component: question.component, mode: 'practice',
    response: { choice: 0 }, score: question.marks, maxScore: question.marks, isCorrect: true, isFirstAttempt: true,
    answeredAt: T0 + MIN, dayKey: day(1), ...over,
  };
};

/** Answers every question of a task in a new session, finishes it, returns the session id. */
const completeTask = (adapters, taskId, { startedAt = T0, finishedAt = T0 + 5 * MIN, scoreOf = (q) => q.marks, first = true, dayKey = day(1) } = {}) => {
  const sessionId = openSession(adapters, taskId, { startedAt });
  let score = 0;
  let maxScore = 0;
  for (const question of adapters.content.listQuestions(taskId)) {
    const earned = scoreOf(question);
    adapters.attempts.insertAttempt(attemptFor(adapters, sessionId, question.id, {
      score: earned, isCorrect: earned === question.marks, isFirstAttempt: first, answeredAt: finishedAt - MIN, dayKey,
    }));
    score += earned;
    maxScore += question.marks;
  }
  const answeredCount = adapters.content.listQuestions(taskId).length;
  adapters.attempts.finishSession(sessionId, { finishedAt, score, maxScore, answeredCount });
  return sessionId;
};

const taggedBundle = () => {
  const bundle = emptyBundle();
  const q = (id, taskId, n, tags) => ({
    id, taskId, n, component: 'use-of-english', format: 'text', marks: 1,
    key: { kind: 'text', answers: ['x'], singleWord: true, maxWords: null }, explanationEs: 'Explicación de prueba.', tags, reviewMode: 'item', context: null,
  });
  bundle.tasks = ['a', 'b'].map((id, i) => ({
    id: `tag-${id}`, type: 'rue.p2', paper: 'rue', part: 2, pool: 'practice', title: id, difficulty: 2, tags: [], topicId: null,
    publicPayload: {}, privatePayload: {}, questionIds: [`tag-${id}.1`, `tag-${id}.2`], sortOrder: i,
  }));
  bundle.questions = [
    q('tag-a.1', 'tag-a', 1, ['linkers', 'passive']), q('tag-a.2', 'tag-a', 2, ['linkers']),
    q('tag-b.1', 'tag-b', 1, ['passive']), q('tag-b.2', 'tag-b', 2, []),
  ];
  return bundle;
};

/** Contract of AttemptRepository (adapters.attempts). */
export function runAttemptsContract(label, makeAdapters) {
  contractSuite(`AttemptRepository contract: ${label}`, makeAdapters, (use) => {
    describe('sessions', () => {
      it('creates a session that starts unfinished', () => {
        const { adapters } = use();
        const id = adapters.attempts.createSession({ taskId: 'rue-p1-001', mode: 'practice', examSessionId: null, questionCount: 8, startedAt: T0 });
        expect(id).toBeGreaterThan(0);
        expect(adapters.attempts.getSession(id)).toEqual({
          id, taskId: 'rue-p1-001', mode: 'practice', examSessionId: null, questionCount: 8, answeredCount: 0,
          score: null, maxScore: null, startedAt: T0, finishedAt: null,
        });
      });

      it('returns null for an unknown session', () => {
        expect(use().adapters.attempts.getSession(999)).toBeNull();
      });

      it('finishes a session with its score', () => {
        const { adapters } = use();
        const id = openSession(adapters, 'rue-p1-001');
        adapters.attempts.finishSession(id, { finishedAt: T0 + 3 * MIN, score: 6.5, maxScore: 8, answeredCount: 8 });
        expect(adapters.attempts.getSession(id)).toMatchObject({ finishedAt: T0 + 3 * MIN, score: 6.5, maxScore: 8, answeredCount: 8 });
      });
    });

    describe('attempts', () => {
      it('stores and reads back an attempt', () => {
        const { adapters } = use();
        const sessionId = openSession(adapters, 'rue-p2-001');
        const input = attemptFor(adapters, sessionId, 'rue-p2-001.1', { response: { text: 'despite' }, score: 0, isCorrect: false });
        const id = adapters.attempts.insertAttempt(input);
        expect(adapters.attempts.getAttempt(id)).toEqual({ ...input, id, acceptedByUser: false });
        expect(adapters.attempts.getAttempt(999)).toBeNull();
      });

      it('knows whether a question was ever attempted', () => {
        const { adapters } = use();
        expect(adapters.attempts.hasAnyAttempt('rue-p1-001.1')).toBe(false);
        const sessionId = openSession(adapters, 'rue-p1-001');
        adapters.attempts.insertAttempt(attemptFor(adapters, sessionId, 'rue-p1-001.1'));
        expect(adapters.attempts.hasAnyAttempt('rue-p1-001.1')).toBe(true);
        expect(adapters.attempts.hasAnyAttempt('rue-p1-001.2')).toBe(false);
      });

      it('refuses a second first attempt for the same question (unique index)', () => {
        const { adapters } = use();
        const a = openSession(adapters, 'rue-p1-001');
        const b = openSession(adapters, 'rue-p1-001');
        adapters.attempts.insertAttempt(attemptFor(adapters, a, 'rue-p1-001.1'));
        expect(() => adapters.attempts.insertAttempt(attemptFor(adapters, b, 'rue-p1-001.1'))).toThrow();
        expect(() => adapters.attempts.insertAttempt(attemptFor(adapters, b, 'rue-p1-001.1', { isFirstAttempt: false }))).not.toThrow();
      });

      it('refuses two attempts for the same question in one session', () => {
        const { adapters } = use();
        const a = openSession(adapters, 'rue-p1-001');
        adapters.attempts.insertAttempt(attemptFor(adapters, a, 'rue-p1-001.1', { isFirstAttempt: false }));
        expect(() => adapters.attempts.insertAttempt(attemptFor(adapters, a, 'rue-p1-001.1', { isFirstAttempt: false }))).toThrow();
      });

      it('finds an attempt by session and question, and lists a session in insertion order', () => {
        const { adapters } = use();
        const sessionId = openSession(adapters, 'rue-p1-001');
        const ids = ['rue-p1-001.3', 'rue-p1-001.1', 'rue-p1-001.2'].map((q) => adapters.attempts.insertAttempt(attemptFor(adapters, sessionId, q)));
        expect(adapters.attempts.getSessionAttempt(sessionId, 'rue-p1-001.1').id).toBe(ids[1]);
        expect(adapters.attempts.getSessionAttempt(sessionId, 'rue-p1-001.8')).toBeNull();
        expect(adapters.attempts.listSessionAttempts(sessionId).map((a) => a.id)).toEqual(ids);
        expect(adapters.attempts.listSessionAttempts(999)).toEqual([]);
      });

      it('accepting an attempt makes it correct with the given score', () => {
        const { adapters } = use();
        const sessionId = openSession(adapters, 'rue-p2-001');
        const id = adapters.attempts.insertAttempt(attemptFor(adapters, sessionId, 'rue-p2-001.1', { score: 0, isCorrect: false }));
        adapters.attempts.acceptAttempt(id, 1);
        expect(adapters.attempts.getAttempt(id)).toMatchObject({ score: 1, maxScore: 1, isCorrect: true, acceptedByUser: true });
      });

      it('keeps user-accepted answers per question, without duplicates, in a stable order', () => {
        const { adapters } = use();
        expect(adapters.attempts.listUserAcceptedAnswers('rue-p2-001.1')).toEqual([]);
        adapters.attempts.addUserAcceptedAnswer('rue-p2-001.1', 'whilst', 20);
        adapters.attempts.addUserAcceptedAnswer('rue-p2-001.1', 'although', 10);
        adapters.attempts.addUserAcceptedAnswer('rue-p2-001.1', 'whilst', 30);
        adapters.attempts.addUserAcceptedAnswer('rue-p2-001.2', 'other', 10);
        expect(adapters.attempts.listUserAcceptedAnswers('rue-p2-001.1')).toEqual(['although', 'whilst']);
      });
    });

    describe('aggregates over first attempts', () => {
      const seed = (adapters) => {
        // rue.p1 (reading), 8 questions: day 1 all correct. rue.p4 (use-of-english, kwt 2 marks): day 2 half.
        completeTask(adapters, 'rue-p1-001', { dayKey: day(1) });
        completeTask(adapters, 'rue-p4-001', { dayKey: day(2), scoreOf: (q) => (q.n % 2 === 0 ? q.marks : 1) });
        // A repeat of rue.p1 never counts.
        completeTask(adapters, 'rue-p1-001', { dayKey: day(3), first: false, scoreOf: () => 0 });
      };

      it('groups by component and ignores repetitions', () => {
        const { adapters } = use();
        seed(adapters);
        expect(adapters.attempts.aggregateFirstAttempts({ by: 'component' })).toEqual([
          { key: 'reading', score: 8, maxScore: 8, count: 8, fullCount: 8 },
          { key: 'use-of-english', score: 9, maxScore: 12, count: 6, fullCount: 3 },
        ]);
      });

      it('groups by task type', () => {
        const { adapters } = use();
        seed(adapters);
        expect(adapters.attempts.aggregateFirstAttempts({ by: 'type' }).map((r) => r.key)).toEqual(['rue.p1', 'rue.p4']);
      });

      it('restricts to days from sinceDay (inclusive)', () => {
        const { adapters } = use();
        seed(adapters);
        expect(adapters.attempts.aggregateFirstAttempts({ by: 'component', sinceDay: day(2) }).map((r) => r.key)).toEqual(['use-of-english']);
        expect(adapters.attempts.aggregateFirstAttempts({ by: 'component', sinceDay: day(3) })).toEqual([]);
      });

      it('lists the most recent first attempts first', () => {
        const { adapters } = use();
        const s = openSession(adapters, 'rue-p1-001');
        [1, 2, 3].forEach((n) => adapters.attempts.insertAttempt(attemptFor(adapters, s, `rue-p1-001.${n}`, { answeredAt: T0 + n * MIN, isCorrect: n !== 2, score: n !== 2 ? 1 : 0 })));
        adapters.attempts.insertAttempt(attemptFor(adapters, s, 'rue-p1-001.4', { answeredAt: T0 + 9 * MIN, isFirstAttempt: false }));
        expect(adapters.attempts.recentFirstAttempts(2)).toEqual([
          { questionId: 'rue-p1-001.3', isCorrect: true, answeredAt: T0 + 3 * MIN },
          { questionId: 'rue-p1-001.2', isCorrect: false, answeredAt: T0 + 2 * MIN },
        ]);
        expect(adapters.attempts.recentFirstAttempts(10)).toHaveLength(3);
      });

      it('counts first attempts, optionally by type and only full marks', () => {
        const { adapters } = use();
        seed(adapters);
        expect(adapters.attempts.countFirstAttempts()).toBe(14);
        expect(adapters.attempts.countFirstAttempts({ type: 'rue.p4' })).toBe(6);
        expect(adapters.attempts.countFirstAttempts({ fullOnly: true })).toBe(11);
        expect(adapters.attempts.countFirstAttempts({ type: 'rue.p4', fullOnly: true })).toBe(3);
        expect(adapters.attempts.countFirstAttempts({ type: 'listening.p1' })).toBe(0);
      });

      it('sums the last N first attempts of a type', () => {
        const { adapters } = use();
        const s = openSession(adapters, 'rue-p1-001');
        [1, 2, 3, 4].forEach((n) => adapters.attempts.insertAttempt(attemptFor(adapters, s, `rue-p1-001.${n}`, { answeredAt: T0 + n * MIN, score: n % 2, isCorrect: n % 2 === 1 })));
        expect(adapters.attempts.recentTypeAccuracy('rue.p1', 3)).toEqual({ score: 1, maxScore: 3, count: 3 });
        expect(adapters.attempts.recentTypeAccuracy('rue.p1', 10)).toEqual({ score: 2, maxScore: 4, count: 4 });
        expect(adapters.attempts.recentTypeAccuracy('rue.p2', 10)).toEqual({ score: 0, maxScore: 0, count: 0 });
      });
    });

    describe('task progress', () => {
      it('returns one row per requested task, empty when there is no history', () => {
        const { adapters } = use();
        expect(adapters.attempts.taskProgress([])).toEqual([]);
        expect(adapters.attempts.taskProgress(['rue-p1-001'])).toEqual([
          { taskId: 'rue-p1-001', sessions: 0, completedSessions: 0, bestScore: null, bestMax: null, lastAt: null, firstCompletedAt: null },
        ]);
      });

      it('counts sessions, completed ones, the best result and the first completion', () => {
        const { adapters } = use();
        openSession(adapters, 'rue-p1-001', { startedAt: T0 }); // abandoned half way
        completeTask(adapters, 'rue-p1-001', { startedAt: T0 + 10 * MIN, finishedAt: T0 + 20 * MIN, scoreOf: (q) => (q.n <= 4 ? 1 : 0), first: true });
        completeTask(adapters, 'rue-p1-001', { startedAt: T0 + 30 * MIN, finishedAt: T0 + 40 * MIN, scoreOf: (q) => (q.n <= 6 ? 1 : 0), first: false });
        completeTask(adapters, 'rue-p1-001', { startedAt: T0 + 50 * MIN, finishedAt: T0 + 60 * MIN, scoreOf: (q) => (q.n <= 2 ? 1 : 0), first: false });
        const [row, other] = adapters.attempts.taskProgress(['rue-p1-001', 'rue-p2-001']);
        expect(row).toEqual({ taskId: 'rue-p1-001', sessions: 4, completedSessions: 3, bestScore: 6, bestMax: 8, lastAt: T0 + 60 * MIN, firstCompletedAt: T0 + 20 * MIN });
        expect(other.sessions).toBe(0);
      });

      it('does not treat a finished session with unanswered questions as completed', () => {
        const { adapters } = use();
        const id = openSession(adapters, 'rue-p1-001');
        adapters.attempts.finishSession(id, { finishedAt: T0 + MIN, score: 3, maxScore: 8, answeredCount: 3 });
        expect(adapters.attempts.taskProgress(['rue-p1-001'])[0]).toMatchObject({ sessions: 1, completedSessions: 0, bestScore: null, firstCompletedAt: null });
      });
    });

    describe('practice planning queries', () => {
      it('reports one stats row per objective practice type', () => {
        const { adapters } = use();
        const rows = adapters.attempts.practiceTypeStats();
        expect(rows.map((r) => r.type)).toEqual([
          'rue.p1', 'rue.p2', 'rue.p3', 'rue.p4', 'rue.p5', 'rue.p6', 'rue.p7', 'listening.p1', 'listening.p2', 'listening.p3', 'listening.p4',
        ]);
        expect(rows[0]).toEqual({ type: 'rue.p1', score: 0, maxScore: 0, count: 0, unseenTasks: 1, totalTasks: 1, lastDay: null });
      });

      it('counts seen tasks, first-attempt accuracy and the last day of any attempt', () => {
        const { adapters } = use();
        completeTask(adapters, 'rue-p1-001', { scoreOf: (q) => (q.n <= 5 ? 1 : 0), dayKey: day(4) });
        completeTask(adapters, 'rue-p1-001', { first: false, dayKey: day(9) });
        const row = adapters.attempts.practiceTypeStats().find((r) => r.type === 'rue.p1');
        expect(row).toEqual({ type: 'rue.p1', score: 5, maxScore: 8, count: 8, unseenTasks: 0, totalTasks: 1, lastDay: day(9) });
      });

      it('picks the next task: unseen first, then the least recently used', () => {
        const { adapters } = use();
        const bundle = emptyBundle();
        bundle.tasks = ['c', 'a', 'b'].map((id, i) => ({
          id: `nx-${id}`, type: 'rue.p3', paper: 'rue', part: 3, pool: 'practice', title: id, difficulty: 2, tags: [], topicId: null,
          publicPayload: {}, privatePayload: {}, questionIds: [], sortOrder: [2, 0, 1][i],
        }));
        bundle.tasks.push({ ...bundle.tasks[0], id: 'nx-mock', pool: 'mock', sortOrder: 9 });
        adapters.content.replaceAll(bundle, { hash: 'h', loadedAt: 1 });
        expect(adapters.attempts.nextPracticeTask('rue.p3')).toBe('nx-a');
        adapters.attempts.createSession({ taskId: 'nx-a', mode: 'practice', examSessionId: null, questionCount: 0, startedAt: T0 + 5 * MIN });
        expect(adapters.attempts.nextPracticeTask('rue.p3')).toBe('nx-b');
        adapters.attempts.createSession({ taskId: 'nx-b', mode: 'practice', examSessionId: null, questionCount: 0, startedAt: T0 + 1 * MIN });
        adapters.attempts.createSession({ taskId: 'nx-c', mode: 'practice', examSessionId: null, questionCount: 0, startedAt: T0 + 9 * MIN });
        expect(adapters.attempts.nextPracticeTask('rue.p3')).toBe('nx-b');
        expect(adapters.attempts.nextPracticeTask('rue.p1')).toBeNull();
      });

      it('does not count review-mode sessions as seen, practiced or progress', () => {
        const { adapters } = use();
        const review = (taskId, startedAt) => adapters.attempts.createSession({ taskId, mode: 'review', examSessionId: null, questionCount: 0, startedAt });
        review('rue-p1-001', T0);
        expect(adapters.attempts.practiceTypeStats().find((r) => r.type === 'rue.p1').unseenTasks).toBe(1);
        expect(adapters.attempts.taskProgress(['rue-p1-001'])[0]).toEqual({ taskId: 'rue-p1-001', sessions: 0, completedSessions: 0, bestScore: null, bestMax: null, lastAt: null, firstCompletedAt: null });
        const bundle = emptyBundle();
        bundle.tasks = ['a', 'b'].map((id, i) => ({
          id: `rv-${id}`, type: 'rue.p3', paper: 'rue', part: 3, pool: 'practice', title: id, difficulty: 2, tags: [], topicId: null,
          publicPayload: {}, privatePayload: {}, questionIds: [], sortOrder: i,
        }));
        adapters.content.replaceAll(bundle, { hash: 'h', loadedAt: 1 });
        review('rv-a', T0);
        expect(adapters.attempts.nextPracticeTask('rue.p3')).toBe('rv-a');
        adapters.attempts.createSession({ taskId: 'rv-a', mode: 'practice', examSessionId: null, questionCount: 0, startedAt: T0 });
        expect(adapters.attempts.nextPracticeTask('rue.p3')).toBe('rv-b');
      });

      it('finds the latest review session to reuse', () => {
        const { adapters } = use();
        expect(adapters.attempts.latestReviewSession()).toBeNull();
        adapters.attempts.createSession({ taskId: 'rue-p1-001', mode: 'practice', examSessionId: null, questionCount: 8, startedAt: T0 });
        const first = adapters.attempts.createSession({ taskId: 'rue-p1-001', mode: 'review', examSessionId: null, questionCount: 0, startedAt: T0 });
        expect(adapters.attempts.latestReviewSession()).toMatchObject({ id: first, mode: 'review' });
        const second = adapters.attempts.createSession({ taskId: 'rue-p2-001', mode: 'review', examSessionId: null, questionCount: 0, startedAt: T0 + MIN });
        expect(adapters.attempts.latestReviewSession().id).toBe(second);
      });

      it('lists the task types of a paper that have a finished, fully answered session', () => {
        const { adapters } = use();
        openSession(adapters, 'rue-p2-001'); // unfinished
        completeTask(adapters, 'rue-p1-001');
        completeTask(adapters, 'rue-p4-001');
        completeTask(adapters, 'listening-p1-001');
        completeTask(adapters, 'mt-conditionals'); // mini-tests are not exam parts
        expect(adapters.attempts.completedTaskTypes('rue')).toEqual(['rue.p1', 'rue.p4']);
        expect(adapters.attempts.completedTaskTypes('listening')).toEqual(['listening.p1']);
        expect(adapters.attempts.completedTaskTypes('speaking')).toEqual([]);
      });

      it('counts distinct mini-tests whose best finished session reaches the threshold', () => {
        const { adapters } = use();
        expect(adapters.attempts.countPassedMinitests(0.8)).toBe(0);
        const failing = adapters.attempts.createSession({ taskId: 'mt-conditionals', mode: 'minitest', examSessionId: null, questionCount: 8, startedAt: T0 });
        adapters.attempts.finishSession(failing, { finishedAt: T0 + MIN, score: 6, maxScore: 8, answeredCount: 8 });
        expect(adapters.attempts.countPassedMinitests(0.8)).toBe(0);
        const passing = adapters.attempts.createSession({ taskId: 'mt-conditionals', mode: 'minitest', examSessionId: null, questionCount: 8, startedAt: T0 + 5 * MIN });
        adapters.attempts.finishSession(passing, { finishedAt: T0 + 6 * MIN, score: 7, maxScore: 8, answeredCount: 8 });
        const again = adapters.attempts.createSession({ taskId: 'mt-conditionals', mode: 'minitest', examSessionId: null, questionCount: 8, startedAt: T0 + 9 * MIN });
        adapters.attempts.finishSession(again, { finishedAt: T0 + 10 * MIN, score: 8, maxScore: 8, answeredCount: 8 });
        expect(adapters.attempts.countPassedMinitests(0.8)).toBe(1);
        expect(adapters.attempts.countPassedMinitests(1)).toBe(1);
        // A session that is not in minitest mode is ignored.
        completeTask(adapters, 'mt-conditionals');
        expect(adapters.attempts.countPassedMinitests(0.8)).toBe(1);
      });

      it('ranks the tags of failed first attempts since a day', () => {
        const { adapters } = use();
        adapters.content.replaceAll(taggedBundle(), { hash: 'h', loadedAt: 1 });
        const a = openSession(adapters, 'tag-a');
        const b = openSession(adapters, 'tag-b');
        const miss = (sessionId, questionId, over = {}) => adapters.attempts.insertAttempt({
          questionId, sessionId, taskId: questionId.split('.')[0], taskType: 'rue.p2', component: 'use-of-english', mode: 'practice',
          response: { text: 'no' }, score: 0, maxScore: 1, isCorrect: false, isFirstAttempt: true, answeredAt: T0, dayKey: day(5), ...over,
        });
        miss(a, 'tag-a.1');
        miss(a, 'tag-a.2');
        miss(b, 'tag-b.1', { dayKey: day(2) });
        miss(b, 'tag-b.2'); // no tags
        const repeat = openSession(adapters, 'tag-a');
        miss(repeat, 'tag-a.1', { isFirstAttempt: false });
        expect(adapters.attempts.topWrongTags({ sinceDay: day(1), limit: 10 })).toEqual([
          { tag: 'linkers', count: 2 },
          { tag: 'passive', count: 2 },
        ]);
        expect(adapters.attempts.topWrongTags({ sinceDay: day(3), limit: 10 })).toEqual([
          { tag: 'linkers', count: 2 },
          { tag: 'passive', count: 1 },
        ]);
        expect(adapters.attempts.topWrongTags({ sinceDay: day(1), limit: 1 })).toHaveLength(1);
      });
    });

    describe('v2.1 progress queries', () => {
      /** One first attempt on a fixture question with the given outcome. */
      const first = (adapters, questionId, over = {}) => {
        const sessionId = openSession(adapters, adapters.content.getQuestion(questionId).taskId);
        return adapters.attempts.insertAttempt(attemptFor(adapters, sessionId, questionId, over));
      };

      describe('listFirstAttempts', () => {
        it('returns first attempts only, with the task title and the question number', () => {
          const { adapters } = use();
          const id = first(adapters, 'rue-p2-001.3', { score: 0, isCorrect: false, answeredAt: T0 + 5, dayKey: day(4) });
          const sessionId = openSession(adapters, 'rue-p2-001');
          adapters.attempts.insertAttempt(attemptFor(adapters, sessionId, 'rue-p2-001.4', { isFirstAttempt: false }));
          expect(adapters.attempts.listFirstAttempts({ limit: 10 })).toEqual([{
            attemptId: id, questionId: 'rue-p2-001.3', taskId: 'rue-p2-001', taskTitle: 'A day out with the cousins', n: 3,
            component: 'use-of-english', isCorrect: false, partial: false, answeredAt: T0 + 5, dayKey: day(4),
          }]);
        });

        it('marks a half-credit answer as partial, not correct', () => {
          const { adapters } = use();
          const question = adapters.content.listQuestions('rue-p4-001').find((q) => q.marks === 2);
          first(adapters, question.id, { score: 1, isCorrect: false });
          const [row] = adapters.attempts.listFirstAttempts({ limit: 5 });
          expect(row).toMatchObject({ questionId: question.id, isCorrect: false, partial: true });
        });

        it('takes the most recent ones and returns them oldest first', () => {
          const { adapters } = use();
          first(adapters, 'rue-p2-001.1', { answeredAt: T0 + 10 });
          first(adapters, 'rue-p2-001.2', { answeredAt: T0 + 30 });
          first(adapters, 'rue-p2-001.3', { answeredAt: T0 + 20 });
          expect(adapters.attempts.listFirstAttempts({ limit: 2 }).map((r) => r.questionId)).toEqual(['rue-p2-001.3', 'rue-p2-001.2']);
          expect(adapters.attempts.listFirstAttempts({ limit: 10 }).map((r) => r.questionId)).toEqual(['rue-p2-001.1', 'rue-p2-001.3', 'rue-p2-001.2']);
        });

        it('breaks ties by id', () => {
          const { adapters } = use();
          first(adapters, 'rue-p2-001.1', { answeredAt: T0 });
          first(adapters, 'rue-p2-001.2', { answeredAt: T0 });
          expect(adapters.attempts.listFirstAttempts({ limit: 10 }).map((r) => r.questionId)).toEqual(['rue-p2-001.1', 'rue-p2-001.2']);
        });

        it('filters by component and by first day', () => {
          const { adapters } = use();
          first(adapters, 'rue-p2-001.1', { dayKey: day(1) });
          first(adapters, 'rue-p2-001.2', { dayKey: day(6) });
          first(adapters, 'rue-p5-001.1', { dayKey: day(6) });
          first(adapters, 'listening-p1-001.1', { dayKey: day(6) });
          expect(adapters.attempts.listFirstAttempts({ component: 'use-of-english', limit: 10 }).map((r) => r.questionId)).toEqual(['rue-p2-001.1', 'rue-p2-001.2']);
          expect(adapters.attempts.listFirstAttempts({ component: 'reading', limit: 10 }).map((r) => r.questionId)).toEqual(['rue-p5-001.1']);
          expect(adapters.attempts.listFirstAttempts({ sinceDay: day(6), limit: 10 })).toHaveLength(3);
          expect(adapters.attempts.listFirstAttempts({ component: 'listening', sinceDay: day(7), limit: 10 })).toEqual([]);
        });

        it('is empty without attempts', () => {
          expect(use().adapters.attempts.listFirstAttempts({ limit: 10 })).toEqual([]);
        });
      });

      describe('firstAttemptsByWeek', () => {
        // 2026-10-05 is a Monday.
        it('groups first attempts by Monday of their day and by component', () => {
          const { adapters } = use();
          first(adapters, 'rue-p2-001.1', { dayKey: '2026-10-05', score: 1 }); // Monday
          first(adapters, 'rue-p2-001.2', { dayKey: '2026-10-11', score: 0, isCorrect: false }); // Sunday of the same week
          first(adapters, 'rue-p5-001.1', { dayKey: '2026-10-07' });
          first(adapters, 'rue-p2-001.3', { dayKey: '2026-10-12' }); // next Monday
          expect(adapters.attempts.firstAttemptsByWeek()).toEqual([
            { weekStart: '2026-10-05', component: 'reading', score: 2, maxScore: 2, count: 1 },
            { weekStart: '2026-10-05', component: 'use-of-english', score: 1, maxScore: 2, count: 2 },
            { weekStart: '2026-10-12', component: 'use-of-english', score: 1, maxScore: 1, count: 1 },
          ]);
        });

        it('ignores repeated attempts and honours sinceDay', () => {
          const { adapters } = use();
          first(adapters, 'rue-p2-001.1', { dayKey: '2026-09-30' });
          first(adapters, 'rue-p2-001.2', { dayKey: '2026-10-06' });
          const sessionId = openSession(adapters, 'rue-p2-001');
          adapters.attempts.insertAttempt(attemptFor(adapters, sessionId, 'rue-p2-001.3', { isFirstAttempt: false, dayKey: '2026-10-06' }));
          expect(adapters.attempts.firstAttemptsByWeek({ sinceDay: '2026-10-01' })).toEqual([
            { weekStart: '2026-10-05', component: 'use-of-english', score: 1, maxScore: 1, count: 1 },
          ]);
          expect(adapters.attempts.firstAttemptsByWeek()).toHaveLength(2);
        });

        it('puts a Sunday in the week that started the Monday before', () => {
          const { adapters } = use();
          first(adapters, 'rue-p2-001.1', { dayKey: '2026-11-01' }); // Sunday
          expect(adapters.attempts.firstAttemptsByWeek()[0].weekStart).toBe('2026-10-26');
        });

        it('is empty without attempts', () => {
          expect(use().adapters.attempts.firstAttemptsByWeek()).toEqual([]);
        });
      });
    });
  });
}
