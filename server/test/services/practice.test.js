import { describe, expect, it } from 'vitest';
import { allCorrect, allWrong, makeEnv } from './helpers.js';

const start = (env, taskId = 'rue-p2-001', mode = 'practice') => env.services.practice.createSession({ taskId, mode }).session;
const codeOf = async (fn) => {
  try {
    await fn();
  } catch (error) {
    return error.code;
  }
  return null;
};

describe('PracticeService.createSession', () => {
  it('creates a session for a practice task', () => {
    const env = makeEnv();
    const { session } = env.services.practice.createSession({ taskId: 'rue-p2-001', mode: 'practice' });
    expect(session).toMatchObject({ taskId: 'rue-p2-001', mode: 'practice', questionCount: 8, startedAt: env.clock.now() });
    expect(session.id).toBeGreaterThan(0);
  });

  it('rejects unknown tasks, non objective types and a mini-test mode on other tasks', async () => {
    const env = makeEnv();
    expect(await codeOf(() => env.services.practice.createSession({ taskId: 'nope', mode: 'practice' }))).toBe('NOT_FOUND');
    expect(await codeOf(() => env.services.practice.createSession({ taskId: 'writing-p1-001', mode: 'practice' }))).toBe('VALIDATION_ERROR');
    expect(await codeOf(() => env.services.practice.createSession({ taskId: 'rue-p2-001', mode: 'minitest' }))).toBe('VALIDATION_ERROR');
    expect(await codeOf(() => env.services.practice.createSession({ taskId: 'mock1-rue-p1', mode: 'practice' }))).toBe('VALIDATION_ERROR');
    expect(env.services.practice.createSession({ taskId: 'mt-conditionals', mode: 'minitest' }).session.questionCount).toBe(8);
  });
});

describe('PracticeService: a task deleted under an open session', () => {
  it('answers NOT_FOUND instead of failing when the generated task is gone', async () => {
    const env = makeEnv();
    env.adapters.generated.insert({ id: 'rue-p2-ai-0001', type: 'rue.p2', title: 'T', difficulty: 2, tags: ['ai-generated'], topic: null, source: {}, publicPayload: {}, warnings: [], model: 'm', createdAt: 1 }, []);
    const { session } = env.services.practice.createSession({ taskId: 'rue-p2-ai-0001', mode: 'practice' });
    env.adapters.generated.remove('rue-p2-ai-0001');
    expect(await codeOf(() => env.services.practice.submitAnswers(session.id, []))).toBe('NOT_FOUND');
    expect(await codeOf(() => env.services.practice.finishSession(session.id))).toBe('NOT_FOUND');
  });
});

describe('PracticeService: reading evidence', () => {
  const answerP5 = (env, choice) => {
    const session = start(env, 'rue-p5-001');
    return env.services.practice.submitAnswers(session.id, [{ questionId: 'rue-p5-001.1', response: { choice } }]);
  };

  it('returns the evidence of a graded Part 5 question, right or wrong', () => {
    const wrong = answerP5(makeEnv(), 3);
    expect(wrong.results[0]).toMatchObject({ correct: false, evidence: 'She trained as an accountant' });
    const right = answerP5(makeEnv(), makeEnv().adapters.content.getQuestion('rue-p5-001.1').key.answer);
    expect(right.results[0]).toMatchObject({ correct: true, evidence: 'She trained as an accountant' });
  });

  it('returns no evidence for the other parts', () => {
    const env = makeEnv();
    const session = start(env);
    expect(env.services.practice.submitAnswers(session.id, allCorrect('rue-p2-001').slice(0, 1)).results[0]).not.toHaveProperty('evidence');
  });

  it('never ships the evidence with the task before an answer is graded', () => {
    const env = makeEnv();
    const hasEvidence = (value) => (value && typeof value === 'object' ? Object.entries(value).some(([key, inner]) => key === 'evidence' || hasEvidence(inner)) : false);
    for (const id of ['rue-p5-001', 'rue-p7-001']) {
      const body = env.services.content.getTask(id);
      expect(hasEvidence(body), id).toBe(false);
    }
  });

  it('returns the evidence when a Part 5 error is answered in review', () => {
    const env = makeEnv();
    answerP5(env, 3);
    env.clock.advanceMinutes(60 * 24 * 2); // the error card comes due
    const answer = env.services.review.answerError(env.adapters.srs.get('error', 'rue-p5-001.1').id, { choice: 3 });
    expect(answer.result).toMatchObject({ questionId: 'rue-p5-001.1', evidence: 'She trained as an accountant' });
  });
});

describe('PracticeService.submitAnswers: first attempt rule', () => {
  it('grades answers and gives first attempt XP', () => {
    const env = makeEnv();
    const session = start(env);
    const { results, rewards } = env.services.practice.submitAnswers(session.id, allCorrect('rue-p2-001').slice(0, 2));
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({ questionId: 'rue-p2-001.1', score: 1, maxScore: 1, correct: true, isFirstAttempt: true, canAccept: false });
    expect(results[0].attemptId).toBeGreaterThan(0);
    expect(rewards.xpGained).toBeGreaterThanOrEqual(20);
    expect(env.adapters.xp.total()).toBe(rewards.xpTotal);
    expect(env.adapters.studyDays.get(env.clock.today())).toMatchObject({ firstScore: 2, firstMax: 2, reviewCount: 0 });
  });

  it('only the first attempt of a question counts for accuracy; repeats are review activity', () => {
    const env = makeEnv();
    const first = start(env);
    env.services.practice.submitAnswers(first.id, [{ questionId: 'rue-p2-001.1', response: { text: 'wrong' } }]);
    const second = start(env);
    const { results, rewards } = env.services.practice.submitAnswers(second.id, [{ questionId: 'rue-p2-001.1', response: { text: 'to' } }]);
    expect(results[0]).toMatchObject({ score: 1, isFirstAttempt: false });
    expect(env.adapters.attempts.aggregateFirstAttempts({ by: 'component' })).toEqual([{ key: 'use-of-english', score: 0, maxScore: 1, count: 1, fullCount: 0 }]);
    expect(rewards.items.find((i) => i.source === 'question_review').amount).toBe(4);
    expect(env.adapters.studyDays.get(env.clock.today())).toMatchObject({ firstScore: 0, firstMax: 1, reviewCount: 1 });
  });

  it('blank answers count as a failure and use up the first attempt', () => {
    const env = makeEnv();
    const session = start(env);
    const { results } = env.services.practice.submitAnswers(session.id, [{ questionId: 'rue-p2-001.3', response: { text: '' } }]);
    expect(results[0]).toMatchObject({ score: 0, reason: 'blank', isFirstAttempt: true });
    expect(env.adapters.attempts.hasAnyAttempt('rue-p2-001.3')).toBe(true);
    const again = start(env);
    expect(env.services.practice.submitAnswers(again.id, [{ questionId: 'rue-p2-001.3', response: { text: 'how' } }]).results[0].isFirstAttempt).toBe(false);
  });

  it('the unique index rejects a second first attempt and the whole answer batch rolls back', async () => {
    const env = makeEnv();
    const first = start(env);
    env.services.practice.submitAnswers(first.id, [{ questionId: 'rue-p2-001.1', response: { text: 'to' } }]);
    const xpBefore = env.adapters.xp.total();
    const second = start(env);
    env.adapters.attempts.hasAnyAttempt = () => false; // the logic fails, the database must still refuse
    const failure = await codeOf(() => env.services.practice.submitAnswers(second.id, [
      { questionId: 'rue-p2-001.2', response: { text: 'since' } },
      { questionId: 'rue-p2-001.1', response: { text: 'to' } },
    ]));
    expect(failure).not.toBeNull();
    expect(env.adapters.attempts.listSessionAttempts(second.id)).toEqual([]);
    expect(env.adapters.xp.total()).toBe(xpBefore);
  });

  it('creates an error card for a wrong answer, due tomorrow', () => {
    const env = makeEnv();
    env.services.practice.submitAnswers(start(env).id, [{ questionId: 'rue-p2-001.2', response: { text: 'for' } }]);
    expect(env.adapters.srs.get('error', 'rue-p2-001.2')).toMatchObject({ box: 1, dueDay: '2026-11-06', retired: false });
    env.services.practice.submitAnswers(start(env).id, [{ questionId: 'rue-p2-001.1', response: { text: 'to' } }]);
    expect(env.adapters.srs.get('error', 'rue-p2-001.1')).toBeNull();
  });

  it('rejects answers twice in a session, foreign questions and finished sessions', async () => {
    const env = makeEnv();
    const session = start(env);
    env.services.practice.submitAnswers(session.id, [{ questionId: 'rue-p2-001.1', response: { text: 'to' } }]);
    expect(await codeOf(() => env.services.practice.submitAnswers(session.id, [{ questionId: 'rue-p2-001.1', response: { text: 'to' } }]))).toBe('ALREADY_ANSWERED');
    expect(await codeOf(() => env.services.practice.submitAnswers(session.id, [{ questionId: 'rue-p2-001.4', response: { text: 'that' } }, { questionId: 'rue-p2-001.4', response: { text: 'that' } }]))).toBe('ALREADY_ANSWERED');
    expect(await codeOf(() => env.services.practice.submitAnswers(session.id, [{ questionId: 'rue-p3-001.1', response: { text: 'x' } }]))).toBe('VALIDATION_ERROR');
    expect(await codeOf(() => env.services.practice.submitAnswers(999, [{ questionId: 'rue-p2-001.1', response: { text: 'x' } }]))).toBe('NOT_FOUND');
    env.services.practice.finishSession(session.id);
    expect(await codeOf(() => env.services.practice.submitAnswers(session.id, [{ questionId: 'rue-p2-001.5', response: { text: 'any' } }]))).toBe('SESSION_FINISHED');
  });
});

describe('PracticeService.finishSession', () => {
  it('completing a task the first time gives task XP and a sticker', () => {
    const env = makeEnv();
    const session = start(env);
    env.services.practice.submitAnswers(session.id, allCorrect('rue-p2-001'));
    env.clock.advanceMinutes(6);
    const { session: done, rewards } = env.services.practice.finishSession(session.id);
    expect(done).toMatchObject({ id: session.id, score: 8, maxScore: 8, answeredCount: 8, questionCount: 8, finishedAt: env.clock.now() });
    expect(rewards.items.find((i) => i.source === 'task_complete').amount).toBe(5);
    expect(rewards.sticker).toMatchObject({ taskId: 'rue-p2-001', score: 8, maxScore: 8, variant: 'use-of-english', component: 'use-of-english', isNew: true });
    expect(env.adapters.studyDays.get(env.clock.today())).toMatchObject({ tasksCompleted: 1 });
    expect(env.adapters.studyDays.get(env.clock.today()).minutes).toBeCloseTo(6);
  });

  it('completing it again gives less XP and no new sticker', () => {
    const env = makeEnv();
    for (let round = 0; round < 2; round += 1) {
      const session = start(env);
      env.services.practice.submitAnswers(session.id, allCorrect('rue-p2-001'));
      var { rewards } = env.services.practice.finishSession(session.id);
    }
    expect(rewards.items.find((i) => i.source === 'task_complete').amount).toBe(2);
    expect(rewards.sticker).toBeNull();
  });

  it('a session with unanswered questions gives no task XP, no sticker and no completion', () => {
    const env = makeEnv();
    const session = start(env);
    env.services.practice.submitAnswers(session.id, allCorrect('rue-p2-001').slice(0, 3));
    const { session: done, rewards } = env.services.practice.finishSession(session.id);
    expect(done).toMatchObject({ answeredCount: 3, questionCount: 8 });
    expect(rewards.sticker).toBeNull();
    expect(rewards.items.some((i) => i.source === 'task_complete')).toBe(false);
    expect(env.adapters.attempts.taskProgress(['rue-p2-001'])[0]).toMatchObject({ completedSessions: 0, firstCompletedAt: null });
  });

  it('rejects finishing twice', async () => {
    const env = makeEnv();
    const session = start(env);
    env.services.practice.finishSession(session.id);
    expect(await codeOf(() => env.services.practice.finishSession(session.id))).toBe('SESSION_FINISHED');
    expect(await codeOf(() => env.services.practice.finishSession(404))).toBe('NOT_FOUND');
  });

  it('a perfect rue task unlocks the perfect-task badge', () => {
    const env = makeEnv();
    const session = start(env, 'rue-p1-001');
    env.services.practice.submitAnswers(session.id, allCorrect('rue-p1-001'));
    const { rewards } = env.services.practice.finishSession(session.id);
    expect(rewards.badgesUnlocked.map((b) => b.id)).toContain('perfect-task');
  });

  it('a mini-test passed with 80 percent gives XP once', () => {
    const env = makeEnv();
    const session = start(env, 'mt-conditionals', 'minitest');
    const answers = [
      { choice: 1 }, { choice: 1 }, { choice: 1 }, { choice: 0 }, { text: 'rains' }, { text: 'were' }, { text: 'celebration' }, { text: 'had had enough' },
    ].map((response, i) => ({ questionId: `mt-conditionals.${i + 1}`, response }));
    env.services.practice.submitAnswers(session.id, answers);
    const { rewards } = env.services.practice.finishSession(session.id);
    expect(rewards.items.find((i) => i.source === 'minitest_pass').amount).toBe(15);
    expect(rewards.sticker).toMatchObject({ taskId: 'mt-conditionals', variant: 'paper' });
    const retry = start(env, 'mt-conditionals', 'minitest');
    env.services.practice.submitAnswers(retry.id, answers);
    expect(env.services.practice.finishSession(retry.id).rewards.items.some((i) => i.source === 'minitest_pass')).toBe(false);
  });
});

describe('PracticeService.acceptAttempt ("mine is valid")', () => {
  function wrongAnswer(env) {
    const session = start(env);
    const { results } = env.services.practice.submitAnswers(session.id, [{ questionId: 'rue-p2-001.7', response: { text: 'although' } }]);
    return results[0];
  }

  it('turns the attempt into a full score and fixes day, card and XP', () => {
    const env = makeEnv();
    const wrong = wrongAnswer(env);
    expect(wrong.canAccept).toBe(true);
    expect(env.adapters.srs.get('error', 'rue-p2-001.7')).not.toBeNull();
    const xpBefore = env.adapters.xp.total();
    env.clock.advanceDays(1);
    const { result, rewards } = env.services.practice.acceptAttempt(wrong.attemptId);
    expect(result).toMatchObject({ score: 1, correct: true, canAccept: false });
    expect(env.adapters.attempts.getAttempt(wrong.attemptId)).toMatchObject({ acceptedByUser: true, isCorrect: true, score: 1 });
    expect(env.adapters.attempts.listUserAcceptedAnswers('rue-p2-001.7')).toEqual(['although']);
    expect(env.adapters.studyDays.get('2026-11-05')).toMatchObject({ firstScore: 1, firstMax: 1 });
    expect(env.adapters.srs.get('error', 'rue-p2-001.7').retired).toBe(true);
    expect(env.adapters.flags.list(10)).toHaveLength(1);
    expect(rewards.xpGained).toBeGreaterThanOrEqual(8);
    expect(env.adapters.xp.total() - xpBefore).toBe(rewards.xpGained);
    const again = start(env);
    expect(env.services.practice.submitAnswers(again.id, [{ questionId: 'rue-p2-001.7', response: { text: 'although' } }]).results[0].score).toBe(1);
  });

  it('can only be done once and not for choices or full scores', async () => {
    const env = makeEnv();
    const wrong = wrongAnswer(env);
    env.services.practice.acceptAttempt(wrong.attemptId);
    expect(await codeOf(() => env.services.practice.acceptAttempt(wrong.attemptId))).toBe('CONFLICT');
    const s2 = start(env, 'rue-p1-001');
    const choice = env.services.practice.submitAnswers(s2.id, [{ questionId: 'rue-p1-001.1', response: { choice: 2 } }]).results[0];
    expect(choice.canAccept).toBe(false);
    expect(await codeOf(() => env.services.practice.acceptAttempt(choice.attemptId))).toBe('CONFLICT');
    const s3 = start(env);
    const right = env.services.practice.submitAnswers(s3.id, [{ questionId: 'rue-p2-001.1', response: { text: 'to' } }]).results[0];
    expect(await codeOf(() => env.services.practice.acceptAttempt(right.attemptId))).toBe('CONFLICT');
    expect(await codeOf(() => env.services.practice.acceptAttempt(9999))).toBe('NOT_FOUND');
  });
});

describe('PracticeService.flagContent', () => {
  it('stores a report about a task or question', async () => {
    const env = makeEnv();
    const { id } = env.services.practice.flagContent({ taskId: 'rue-p2-001', questionId: 'rue-p2-001.1', response: 'at', note: 'Creo que vale' });
    expect(id).toBeGreaterThan(0);
    expect(env.adapters.flags.list(5)[0]).toMatchObject({ taskId: 'rue-p2-001', questionId: 'rue-p2-001.1', note: 'Creo que vale' });
    expect(await codeOf(() => env.services.practice.flagContent({ taskId: 'nope', note: '' }))).toBe('NOT_FOUND');
    expect(await codeOf(() => env.services.practice.flagContent({ taskId: 'rue-p2-001', questionId: 'nope.1', note: '' }))).toBe('NOT_FOUND');
  });
});

describe('failures', () => {
  it('helper wrong answers are all wrong', () => {
    const env = makeEnv();
    const session = start(env);
    const { results } = env.services.practice.submitAnswers(session.id, allWrong('rue-p2-001'));
    expect(results.every((r) => r.score === 0)).toBe(true);
  });
});
