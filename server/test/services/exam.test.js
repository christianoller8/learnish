import { describe, expect, it } from 'vitest';
import { makeEnv } from './helpers.js';

const MIN = 60_000;
const codeOf = async (fn) => {
  try {
    await fn();
  } catch (error) {
    return error.code;
  }
  return null;
};
const SCORES5 = { grammarVocabulary: 5, discourseManagement: 5, pronunciation: 5, interactiveCommunication: 5, globalAchievement: 5 };
const WRITING_SCORES = { content: 5, communicativeAchievement: 5, organisation: 5, language: 5 };

/** Correct answers for every question of the tasks of a paper. */
function correctAnswers(env, taskIds) {
  return taskIds.flatMap((taskId) => env.adapters.content.listQuestions(taskId).map((q) => ({
    questionId: q.id,
    response: q.key.kind === 'choice' ? { choice: q.key.answer } : { text: q.key.answers[0] },
  })));
}
const RUE = ['mock1-rue-p1', 'mock1-rue-p2', 'mock1-rue-p3', 'mock1-rue-p4', 'mock1-rue-p5', 'mock1-rue-p6', 'mock1-rue-p7'];
const LISTENING = ['mock1-listening-p1', 'mock1-listening-p2', 'mock1-listening-p3', 'mock1-listening-p4'];

const open = (env, allowPause = false) => env.services.exam.create({ examId: 'mock-1', allowPause }).session;

describe('ExamService.create', () => {
  it('creates a session with the four papers pending and their time', () => {
    const env = makeEnv();
    const session = open(env);
    expect(session).toMatchObject({ examId: 'mock-1', status: 'in_progress', allowPause: false, currentPaper: 'rue', overall: { scale: null, partial: true } });
    expect(session.papers.map((p) => [p.paper, p.status, p.minutes, p.timer.remainingMs, p.timer.running])).toEqual([
      ['rue', 'pending', 75, 75 * MIN, false], ['writing', 'pending', 80, 80 * MIN, false], ['listening', 'pending', 40, 40 * MIN, false], ['speaking', 'pending', 14, 14 * MIN, false],
    ]);
  });

  it('resumes the session in progress instead of creating another one', () => {
    const env = makeEnv();
    const first = open(env);
    const again = env.services.exam.create({ examId: 'mock-1', allowPause: true });
    expect(again.resumed).toBe(true);
    expect(again.session.id).toBe(first.id);
  });

  it('rejects unknown exams and lists the catalogue', async () => {
    const env = makeEnv();
    expect(await codeOf(() => env.services.exam.create({ examId: 'nope', allowPause: false }))).toBe('NOT_FOUND');
    expect(await codeOf(() => env.services.exam.get(77))).toBe('NOT_FOUND');
    expect(await codeOf(() => env.services.exam.getExam('nope'))).toBe('NOT_FOUND');
    const session = open(env);
    expect(env.services.exam.listExams().items).toEqual([{ id: 'mock-1', title: 'Simulacro completo 1', papers: [{ paper: 'rue', minutes: 75 }, { paper: 'writing', minutes: 80 }, { paper: 'listening', minutes: 40 }, { paper: 'speaking', minutes: 14 }], inProgressSessionId: session.id, completedCount: 0, bestOverall: null }]);
    expect(env.services.exam.getExam('mock-1').exam.papers).toHaveLength(4);
    expect(env.services.exam.list({ examId: 'mock-1' }).items[0]).not.toHaveProperty('answers');
  });
});

describe('ExamService flow and timers', () => {
  it('papers are started in order', async () => {
    const env = makeEnv();
    const session = open(env);
    expect(await codeOf(() => env.services.exam.startPaper(session.id, 'listening'))).toBe('CONFLICT');
    const started = env.services.exam.startPaper(session.id, 'rue').session;
    expect(started.papers[0]).toMatchObject({ status: 'in_progress', timer: { running: true, remainingMs: 75 * MIN } });
    expect(await codeOf(() => env.services.exam.startPaper(session.id, 'writing', { part2TaskId: 'mock1-writing-p2a' }))).toBe('CONFLICT');
  });

  it('heartbeats keep the time; a reload pauses the paper without a penalty', () => {
    const env = makeEnv();
    const session = open(env);
    env.services.exam.startPaper(session.id, 'rue');
    env.clock.advance(3 * MIN);
    expect(env.services.exam.timer(session.id, 'heartbeat').timer).toEqual({ remainingMs: 72 * MIN, running: true, endsAt: env.clock.now() + 72 * MIN });
    env.clock.advance(5 * MIN); // the app is closed: no more heartbeats
    const reloaded = env.services.exam.get(session.id).session;
    expect(reloaded.papers[0].timer).toEqual({ remainingMs: 72 * MIN, running: false, endsAt: null });
    env.clock.advance(MIN);
    const resumed = env.services.exam.startPaper(session.id, 'rue').session;
    expect(resumed.papers[0].timer.running).toBe(true);
    expect(resumed.papers[0].timer.remainingMs).toBe(72 * MIN);
  });

  it('a read while heartbeats are fresh leaves the running timer alone', () => {
    const env = makeEnv();
    const session = open(env);
    env.services.exam.startPaper(session.id, 'rue');
    env.clock.advance(3 * MIN);
    env.services.exam.timer(session.id, 'heartbeat');
    env.clock.advance(10_000); // a second tab refetches between heartbeats
    const read = env.services.exam.get(session.id).session;
    expect(read.papers[0].timer).toEqual({ remainingMs: 72 * MIN - 10_000, running: true, endsAt: env.clock.now() + 72 * MIN - 10_000 });
    env.clock.advance(5_000);
    expect(env.services.exam.timer(session.id, 'heartbeat').timer.running).toBe(true);
    expect(env.services.exam.get(session.id).session.papers[0].timer.remainingMs).toBe(72 * MIN - 15_000);
  });

  it('a read settles the paper once the last heartbeat is stale', () => {
    const env = makeEnv();
    const session = open(env);
    env.services.exam.startPaper(session.id, 'rue');
    env.clock.advance(3 * MIN);
    env.services.exam.timer(session.id, 'heartbeat');
    env.clock.advance(46_000);
    expect(env.services.exam.get(session.id).session.papers[0].timer).toEqual({ remainingMs: 72 * MIN, running: false, endsAt: null });
  });

  it('delivers a paper whose time ran out', () => {
    const env = makeEnv();
    const session = open(env);
    env.services.exam.startPaper(session.id, 'rue');
    env.clock.advance(75 * MIN);
    env.services.exam.timer(session.id, 'heartbeat');
    const reloaded = env.services.exam.get(session.id).session;
    expect(reloaded.papers[0].status).toBe('submitted');
    expect(reloaded.papers[0].result.status).toBe('scored');
    expect(reloaded.currentPaper).toBe('writing');
  });

  it('pause and resume need practice mode', async () => {
    const env = makeEnv();
    const strict = open(env, false);
    env.services.exam.startPaper(strict.id, 'rue');
    expect(await codeOf(() => env.services.exam.timer(strict.id, 'pause'))).toBe('CONFLICT');
    expect(await codeOf(() => env.services.exam.timer(strict.id, 'resume'))).toBe('CONFLICT');
    env.services.exam.abandon(strict.id);

    const relaxed = open(env, true);
    env.services.exam.startPaper(relaxed.id, 'rue');
    env.clock.advance(10 * MIN);
    expect(env.services.exam.timer(relaxed.id, 'pause').timer).toEqual({ remainingMs: 65 * MIN, running: false, endsAt: null });
    env.clock.advance(30 * MIN);
    expect(env.services.exam.timer(relaxed.id, 'resume').timer.remainingMs).toBe(65 * MIN);
  });

  it('settle pauses a running paper at its last heartbeat, even in exam mode', () => {
    const env = makeEnv();
    const session = open(env, false);
    env.services.exam.startPaper(session.id, 'rue');
    env.clock.advance(3 * MIN);
    env.services.exam.timer(session.id, 'heartbeat');
    env.clock.advance(10_000); // reloaded 10 s after the last heartbeat: still fresh, so a read would not settle
    expect(env.services.exam.timer(session.id, 'settle').timer).toEqual({ remainingMs: 72 * MIN, running: false, endsAt: null });
    env.clock.advance(5 * MIN);
    expect(env.services.exam.get(session.id).session.papers[0].timer).toEqual({ remainingMs: 72 * MIN, running: false, endsAt: null });
  });

  it('settle on a paused paper changes nothing, and never submits an expired one', () => {
    const env = makeEnv();
    const relaxed = open(env, true);
    env.services.exam.startPaper(relaxed.id, 'rue');
    env.clock.advance(10 * MIN);
    const paused = env.services.exam.timer(relaxed.id, 'pause').timer;
    expect(env.services.exam.timer(relaxed.id, 'settle').timer).toEqual(paused);
    env.services.exam.timer(relaxed.id, 'resume');
    env.clock.advance(75 * MIN);
    env.services.exam.timer(relaxed.id, 'heartbeat'); // time is up, heartbeat at the deadline
    expect(env.services.exam.timer(relaxed.id, 'settle').timer).toEqual({ remainingMs: 0, running: false, endsAt: null });
    expect(env.services.exam.get(relaxed.id).session.papers[0].status).toBe('submitted');
  });

  it('timer needs a paper in progress', async () => {
    const env = makeEnv();
    const session = open(env);
    expect(await codeOf(() => env.services.exam.timer(session.id, 'heartbeat'))).toBe('CONFLICT');
  });

  it('abandoning closes the session and a new one starts from scratch', async () => {
    const env = makeEnv();
    const session = open(env);
    env.services.exam.startPaper(session.id, 'rue');
    expect(env.services.exam.abandon(session.id).session.status).toBe('abandoned');
    expect(await codeOf(() => env.services.exam.abandon(session.id))).toBe('CONFLICT');
    expect(await codeOf(() => env.services.exam.startPaper(session.id, 'rue'))).toBe('CONFLICT');
    const next = env.services.exam.create({ examId: 'mock-1', allowPause: false });
    expect(next.resumed).toBe(false);
    expect(next.session.id).not.toBe(session.id);
    expect(next.session.papers[0].status).toBe('pending');
  });

  it('only saves answers of the paper in progress', async () => {
    const env = makeEnv();
    const session = open(env);
    expect(await codeOf(() => env.services.exam.saveAnswers(session.id, [{ questionId: 'mock1-rue-p2.1', response: { text: 'to' } }]))).toBe('CONFLICT');
    env.services.exam.startPaper(session.id, 'rue');
    expect(env.services.exam.saveAnswers(session.id, [{ questionId: 'mock1-rue-p2.1', response: { text: 'to' } }])).toEqual({ saved: 1 });
    expect(await codeOf(() => env.services.exam.saveAnswers(session.id, [{ questionId: 'mock1-listening-p1.1', response: { choice: 0 } }]))).toBe('CONFLICT');
    expect(env.services.exam.get(session.id).session.answers).toEqual({ 'mock1-rue-p2.1': { text: 'to' } });
  });
});

describe('ExamService.submitPaper', () => {
  function submitRue(env, session, answers) {
    env.services.exam.startPaper(session.id, 'rue');
    env.services.exam.saveAnswers(session.id, answers);
    env.clock.advance(60 * MIN);
    return env.services.exam.submitPaper(session.id, 'rue');
  }

  it('scores reading and use of english from the saved answers', () => {
    const env = makeEnv();
    const session = open(env);
    const { paperResult, rewards, session: after } = submitRue(env, session, correctAnswers(env, RUE));
    expect(paperResult.status).toBe('scored');
    expect(paperResult.components.reading.scale).toBe(190);
    expect(paperResult.components['use-of-english']).toMatchObject({ scale: 190 });
    expect(paperResult.breakdown).toHaveLength(7);
    expect(after.papers[0]).toMatchObject({ status: 'submitted' });
    expect(after.currentPaper).toBe('writing');
    expect(rewards.items.find((i) => i.source === 'mock_paper').amount).toBe(50);
    expect(env.adapters.studyDays.get('2026-11-05').minutes).toBeCloseTo(60);
    expect(env.adapters.attempts.countFirstAttempts()).toBe(52 - 0);
  });

  it('unanswered questions count as failures and use the first attempt', () => {
    const env = makeEnv();
    const session = open(env);
    const { paperResult } = submitRue(env, session, []);
    expect(paperResult.components.reading.raw).toBe(0);
    expect(paperResult.components.reading.scale).toBe(80);
    expect(env.adapters.attempts.hasAnyAttempt('mock1-rue-p1.1')).toBe(true);
    expect(env.adapters.srs.get('error', 'mock1-rue-p1.1')).not.toBeNull();
  });

  it('unanswered questions are recorded but pay no question XP', () => {
    const env = makeEnv();
    const session = open(env);
    const { rewards } = submitRue(env, session, [{ questionId: 'mock1-rue-p2.1', response: { text: 'at' } }]);
    expect(env.adapters.attempts.hasAnyAttempt('mock1-rue-p1.1')).toBe(true);
    expect(env.adapters.attempts.hasAnyAttempt('mock1-rue-p2.2')).toBe(true);
    const questionItems = rewards.items.filter((i) => i.source.startsWith('question_'));
    expect(questionItems).toHaveLength(1);
    expect(env.adapters.xp.total()).toBe(rewards.xpTotal);
    const other = makeEnv();
    const empty = submitRue(other, open(other), []);
    expect(empty.rewards.items.some((i) => i.source.startsWith('question_'))).toBe(false);
  });

  it('a repeated session of the same exam pays less XP', () => {
    const env = makeEnv();
    const first = open(env);
    submitRue(env, first, correctAnswers(env, RUE));
    env.services.exam.abandon(first.id);
    const second = open(env);
    const { rewards } = submitRue(env, second, correctAnswers(env, RUE));
    expect(rewards.items.find((i) => i.source === 'mock_paper').amount).toBe(20);
  });

  it('rejects submitting a paper that is not in progress', async () => {
    const env = makeEnv();
    const session = open(env);
    expect(await codeOf(() => env.services.exam.submitPaper(session.id, 'rue'))).toBe('CONFLICT');
  });
});

describe('ExamService full mock exam', () => {
  it('completes with five scores once Writing and Speaking are self-assessed', () => {
    const env = makeEnv();
    const session = open(env);
    const { exam } = env.services;

    exam.startPaper(session.id, 'rue');
    exam.saveAnswers(session.id, correctAnswers(env, RUE));
    exam.submitPaper(session.id, 'rue');

    expect(exam.startPaper(session.id, 'writing', { part2TaskId: 'mock1-writing-p2a' }).session.papers[1].part2TaskId).toBe('mock1-writing-p2a');
    const drafts = env.adapters.writing.listByExamSession(session.id);
    expect(drafts.map((d) => d.taskId).sort()).toEqual(['mock1-writing-p1', 'mock1-writing-p2a']);
    for (const draft of drafts) env.services.writing.saveDraft(draft.id, { text: 'Some words to write here.', version: draft.version });
    const writingDone = exam.submitPaper(session.id, 'writing');
    expect(writingDone.paperResult.status).toBe('awaiting_self_assessment');
    expect(writingDone.rewards.items.some((i) => i.source === 'writing_submit')).toBe(true);

    exam.startPaper(session.id, 'listening');
    exam.saveAnswers(session.id, correctAnswers(env, LISTENING));
    exam.submitPaper(session.id, 'listening');

    exam.startPaper(session.id, 'speaking');
    const last = exam.submitPaper(session.id, 'speaking');
    expect(last.session.status).toBe('completed');
    expect(last.session.overall.scale).toBeNull();
    expect(last.rewards.items.find((i) => i.source === 'mock_complete').amount).toBe(100);
    expect(last.rewards.sticker).toMatchObject({ taskId: 'mock-1', variant: 'ink', component: null });
    expect(env.adapters.exams.countCompleted()).toBe(1);

    for (const draft of env.adapters.writing.listByExamSession(session.id)) env.services.writing.selfAssess(draft.id, WRITING_SCORES);
    expect(exam.get(session.id).session.overall.scale).toBeNull();
    env.services.speaking.createAssessment({ examSessionId: session.id, scores: SCORES5 });
    const finished = exam.get(session.id).session;
    expect(finished.overall).toEqual({ scale: 190, grade: 'A', cefr: 'C1', partialScale: 190, partial: false });
    expect(env.adapters.exams.bestOverall()).toBe(190);

    const report = exam.report(session.id);
    expect(report.components.map((c) => c.id)).toEqual(['reading', 'use-of-english', 'writing', 'listening', 'speaking']);
    expect(report.components.every((c) => c.scale === 190)).toBe(true);
    expect(report.components[0].label).toBe('Reading');
    expect(report.overall.grade).toBe('A');
    expect(report.parts.length).toBeGreaterThan(10);
    expect(report.wrong).toEqual([]);
    expect(exam.listExams().items[0]).toMatchObject({ inProgressSessionId: null, completedCount: 1, bestOverall: 190 });
  });

  it('the report lists the mistakes with the correct answer', () => {
    const env = makeEnv();
    const session = open(env);
    env.services.exam.startPaper(session.id, 'rue');
    env.services.exam.saveAnswers(session.id, [{ questionId: 'mock1-rue-p2.1', response: { text: 'at' } }]);
    env.services.exam.submitPaper(session.id, 'rue');
    const { wrong } = env.services.exam.report(session.id);
    const q1 = wrong.find((w) => w.questionId === 'mock1-rue-p2.1');
    expect(q1).toMatchObject({ taskId: 'mock1-rue-p2', n: 1, response: { text: 'at' }, correctAnswer: { text: 'to' } });
    expect(q1.explanationEs).toMatch(/\S/);
  });

  it('an empty Writing paper is recorded but earns nothing and unlocks nothing', async () => {
    const env = makeEnv();
    const session = open(env);
    const { exam } = env.services;
    exam.startPaper(session.id, 'rue');
    exam.submitPaper(session.id, 'rue');
    exam.startPaper(session.id, 'writing', { part2TaskId: 'mock1-writing-p2a' });
    const done = exam.submitPaper(session.id, 'writing');
    expect(done.paperResult.status).toBe('awaiting_self_assessment');
    expect(done.rewards.items.filter((i) => i.source.startsWith('writing_'))).toEqual([]);
    expect(done.rewards.sticker).toBeNull();
    const subs = env.adapters.writing.listByExamSession(session.id);
    expect(subs.map((r) => [r.status, r.isFirstSubmission])).toEqual([['submitted', false], ['submitted', false]]);
    expect(env.adapters.writing.countSubmitted()).toBe(0);
    expect(env.adapters.writing.submittedGenres()).toEqual([]);
    expect(env.adapters.writing.hasSubmitted('mock1-writing-p1')).toBe(false);
    expect(await codeOf(() => env.services.writing.modelAnswer('mock1-writing-p1'))).toBe('MODEL_ANSWER_LOCKED');
    expect(exam.report(session.id).session.papers[1].status).toBe('submitted');
  });

  it('requires choosing a valid second writing task', async () => {
    const env = makeEnv();
    const session = open(env);
    env.services.exam.startPaper(session.id, 'rue');
    env.services.exam.submitPaper(session.id, 'rue');
    expect(await codeOf(() => env.services.exam.startPaper(session.id, 'writing'))).toBe('VALIDATION_ERROR');
    expect(await codeOf(() => env.services.exam.startPaper(session.id, 'writing', { part2TaskId: 'writing-p2-001' }))).toBe('VALIDATION_ERROR');
  });
});
