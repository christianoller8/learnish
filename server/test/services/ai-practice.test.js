// Playing generated tasks (MEJORAS R18): they give review XP and activity, and never touch first attempts,
// statistics, the album, error cards or accuracy badges.
import { describe, expect, it } from 'vitest';
import { sampleDraft } from '../../src/adapters/anthropic/fake-drafts.js';
import { aiEnv, codeOf, errorOf } from './ai-helpers.js';

const P2_ANSWERS = ['take', 'no', 'for', 'on', 'of', 'for', 'since', 'that'];

async function withTask(type = 'rue.p2') {
  const env = aiEnv();
  env.ai.nextGenerate(sampleDraft(type));
  const { task } = await env.services.aiStudy.generate({ type });
  return { env, task };
}

const answers = (task, texts) => texts.map((text, i) => ({ questionId: `${task.id}.${i + 1}`, response: { text } }));
const start = (env, task, mode = 'practice') => env.services.practice.createSession({ taskId: task.id, mode }).session;

/** Everything a user could look at that must not move when generated tasks are played. */
function snapshot(env) {
  const { services } = env;
  // The activity totals (answers, tasks) do count: they are study activity. Everything about accuracy must not move.
  const { totals, ...summary } = services.progress.summary();
  return JSON.stringify({
    summary,
    firstAttempts: totals.firstAttempts,
    estimates: services.progress.componentEstimates(),
    album: services.gamification.album(),
    review: services.review.summary(),
    errors: services.review.errorQueue(50),
  });
}

describe('createSession', () => {
  it('starts a session on a generated task', async () => {
    const { env, task } = await withTask();
    expect(env.services.practice.createSession({ taskId: task.id, mode: 'practice' }).session).toMatchObject({ taskId: task.id, mode: 'practice', questionCount: 8 });
  });

  it('does not start a mini-test or a mock on it', async () => {
    const { env, task } = await withTask();
    expect(await codeOf(() => env.services.practice.createSession({ taskId: task.id, mode: 'minitest' }))).toBe('VALIDATION_ERROR');
  });

  it('still reports unknown ids', async () => {
    const { env } = await withTask();
    expect(await codeOf(() => env.services.practice.createSession({ taskId: 'rue-p2-ai-0099', mode: 'practice' }))).toBe('NOT_FOUND');
  });
});

describe('answers', () => {
  it('are never first attempts and pay review XP: 4 for a full score, 1 otherwise', async () => {
    const { env, task } = await withTask();
    const session = start(env, task);
    const { results, rewards } = env.services.practice.submitAnswers(session.id, answers(task, [...P2_ANSWERS.slice(0, 5), 'zzz', 'zzz', 'zzz']));
    expect(results.map((r) => r.isFirstAttempt)).toEqual(Array(8).fill(false));
    expect(results.map((r) => r.correct)).toEqual([true, true, true, true, true, false, false, false]);
    expect(rewards.items.filter((item) => item.source === 'ai_practice').map((item) => item.amount)).toEqual([4, 4, 4, 4, 4, 1, 1, 1]);
    expect(rewards.items.map((item) => item.source)).not.toContain('question_first');
    expect(rewards.items.map((item) => item.source)).not.toContain('question_review');
    expect(rewards.items.find((item) => item.source === 'ai_practice').labelEs).toBe('Pregunta de un ejercicio generado por IA');
  });

  it('are stored as attempts that are not first attempts, even the first time the question is seen', async () => {
    const { env, task } = await withTask();
    const session = start(env, task);
    env.services.practice.submitAnswers(session.id, answers(task, P2_ANSWERS));
    const stored = env.adapters.attempts.listSessionAttempts(session.id);
    expect(stored).toHaveLength(8);
    expect(stored.every((a) => a.isFirstAttempt === false)).toBe(true);
    expect(env.adapters.attempts.hasAnyAttempt(`${task.id}.1`)).toBe(true);
  });

  it('never create an error card, however wrong they are', async () => {
    const { env, task } = await withTask();
    const session = start(env, task);
    env.services.practice.submitAnswers(session.id, answers(task, Array(8).fill('zzz')));
    for (let n = 1; n <= 8; n += 1) expect(env.adapters.srs.get('error', `${task.id}.${n}`)).toBeNull();
  });

  it('count for the streak and the daily goal through their XP', async () => {
    const { env, task } = await withTask();
    const session = start(env, task);
    const { rewards } = env.services.practice.submitAnswers(session.id, answers(task, P2_ANSWERS));
    expect(rewards.xpGained).toBeGreaterThanOrEqual(32);
    expect(rewards.streak.current).toBe(1);
    expect(rewards.dailyGoal.todayXp).toBeGreaterThanOrEqual(32);
  });

  it('keep statistics, readiness inputs, the album and error cards exactly as they were', async () => {
    const { env, task } = await withTask();
    const before = snapshot(env);
    const session = start(env, task);
    env.services.practice.submitAnswers(session.id, answers(task, [...P2_ANSWERS.slice(0, 4), 'zzz', 'zzz', 'zzz', 'zzz']));
    env.services.practice.finishSession(session.id);
    expect(snapshot(env)).toBe(before);
  });

  it('rejects a question of another task and a repeated question like any other', async () => {
    const { env, task } = await withTask();
    const session = start(env, task);
    expect(await codeOf(() => env.services.practice.submitAnswers(session.id, [{ questionId: 'rue-p2-001.1', response: { text: 'to' } }]))).toBe('VALIDATION_ERROR');
    env.services.practice.submitAnswers(session.id, answers(task, ['take']));
    expect(await codeOf(() => env.services.practice.submitAnswers(session.id, answers(task, ['take'])))).toBe('ALREADY_ANSWERED');
  });
});

describe('finishing', () => {
  it('pays 2 XP for the task, gives no sticker and no perfect-task event', async () => {
    const { env, task } = await withTask();
    const session = start(env, task);
    env.services.practice.submitAnswers(session.id, answers(task, P2_ANSWERS));
    const { session: done, rewards } = env.services.practice.finishSession(session.id);
    expect(done).toMatchObject({ score: 8, maxScore: 8, answeredCount: 8 });
    expect(rewards.items.filter((item) => item.source === 'task_complete')).toEqual([expect.objectContaining({ amount: 2 })]);
    expect(rewards.sticker).toBeNull();
    expect(rewards.badgesUnlocked.map((b) => b.id)).not.toContain('perfect-task');
  });

  it('pays 2 XP again on a second completion', async () => {
    const { env, task } = await withTask();
    for (let round = 0; round < 2; round += 1) {
      const session = start(env, task);
      env.services.practice.submitAnswers(session.id, answers(task, P2_ANSWERS));
      const { rewards } = env.services.practice.finishSession(session.id);
      expect(rewards.items.find((item) => item.source === 'task_complete').amount).toBe(2);
    }
  });

  it('shows the progress of the user in the summary of the list', async () => {
    const { env, task } = await withTask();
    const session = start(env, task);
    env.services.practice.submitAnswers(session.id, answers(task, P2_ANSWERS));
    env.services.practice.finishSession(session.id);
    const [item] = env.services.aiStudy.listGenerated({}).items;
    expect(item.progress).toMatchObject({ sessions: 1, completedSessions: 1, bestScore: 8, bestMax: 8 });
  });
});

describe('"mine is valid" and reports', () => {
  it('accepting a typed answer pays the 3 XP of the difference and keeps statistics still', async () => {
    const { env, task } = await withTask();
    const session = start(env, task);
    const { results } = env.services.practice.submitAnswers(session.id, answers(task, ['assume']));
    expect(results[0]).toMatchObject({ correct: false, canAccept: true });
    const before = snapshot(env);
    const { result, rewards } = env.services.practice.acceptAttempt(results[0].attemptId);
    expect(result).toMatchObject({ correct: true, score: 1 });
    expect(rewards.items.find((item) => item.source === 'answer_accepted')).toMatchObject({ amount: 3 });
    expect(snapshot(env)).toBe(before);
    expect(env.adapters.flags.list(5)[0]).toMatchObject({ taskId: task.id, questionId: `${task.id}.1` });
  });

  it('reporting an error marks the task as flagged and leaves the usual content flag', async () => {
    const { env, task } = await withTask();
    const { id } = env.services.practice.flagContent({ taskId: task.id, questionId: `${task.id}.2`, response: 'yes', note: 'La clave 2 no me convence.' });
    expect(id).toBeGreaterThan(0);
    expect(env.adapters.generated.getTask(task.id)).toMatchObject({ status: 'flagged', flagNote: 'La clave 2 no me convence.' });
    expect(env.adapters.flags.list(5)[0]).toMatchObject({ taskId: task.id, questionId: `${task.id}.2`, note: 'La clave 2 no me convence.' });
  });

  it('still rejects reports about unknown tasks and about questions of other tasks', async () => {
    const { env, task } = await withTask();
    expect(await codeOf(() => env.services.practice.flagContent({ taskId: 'rue-p2-ai-0099', note: 'x' }))).toBe('NOT_FOUND');
    expect(await codeOf(() => env.services.practice.flagContent({ taskId: task.id, questionId: 'rue-p2-001.1', note: 'x' }))).toBe('NOT_FOUND');
  });

  it('keeps a task flagged when the same report comes twice', async () => {
    const { env, task } = await withTask();
    env.services.practice.flagContent({ taskId: task.id, note: 'Primera.' });
    env.services.practice.flagContent({ taskId: task.id, note: 'Segunda.' });
    expect(env.adapters.generated.getTask(task.id)).toMatchObject({ status: 'flagged', flagNote: 'Segunda.' });
  });
});

describe('explaining a mistake in a generated task', () => {
  it('works with the same rules as for curated tasks', async () => {
    const { env, task } = await withTask();
    const session = start(env, task);
    const { results } = env.services.practice.submitAnswers(session.id, answers(task, ['assume']));
    env.ai.nextExplain({ whyWrongEs: 'a', whyRightEs: 'b', tipEs: 'c' });
    const { explanation } = await env.services.aiStudy.explain(results[0].attemptId);
    expect(explanation).toMatchObject({ questionId: `${task.id}.1`, cached: false });
    expect(env.ai.explainCalls[0].input).toMatchObject({ taskType: 'rue.p2', responseText: 'assume', correctAnswers: ['take'] });
  });

  it('answers 404 once the task was deleted', async () => {
    const { env, task } = await withTask();
    const session = start(env, task);
    const { results } = env.services.practice.submitAnswers(session.id, answers(task, ['assume']));
    env.services.aiStudy.removeGenerated(task.id);
    expect(await errorOf(() => env.services.aiStudy.explain(results[0].attemptId))).toMatchObject({ code: 'NOT_FOUND' });
    expect(env.adapters.attempts.getAttempt(results[0].attemptId)).not.toBeNull();
  });
});

describe('the detail of a task', () => {
  it('answers with origin generated and its block', async () => {
    const { env, task } = await withTask();
    env.services.aiStudy.updateGenerated(task.id, { status: 'flagged', note: 'Revisar.' });
    const detail = env.services.content.getTask(task.id);
    expect(detail.origin).toBe('generated');
    expect(detail.generated).toEqual({ status: 'flagged', model: 'claude-opus-5-5', createdAt: env.clock.now(), topic: null, flagNote: 'Revisar.', warnings: expect.any(Array) });
    expect(detail.task).toMatchObject({ id: task.id, pool: 'generated', type: 'rue.p2' });
    expect(detail.progress).toEqual({ status: 'new', bestScore: null, maxScore: 8, sessions: 0 });
  });

  it('never ships the keys or the explanations with the task', async () => {
    const { env, task } = await withTask('rue.p5');
    const body = JSON.stringify(env.services.content.getTask(task.id));
    expect(body).not.toMatch(/explanationEs|"answer"|"evidence"/);
  });

  it('keeps curated tasks as origin content', () => {
    const { services } = aiEnv();
    expect(services.content.getTask('rue-p2-001')).toMatchObject({ origin: 'content', generated: null });
  });

  it('still answers 404 for unknown ids', async () => {
    const { env } = await withTask();
    expect(await codeOf(() => env.services.content.getTask('rue-p2-ai-0099'))).toBe('NOT_FOUND');
  });

  it('shows the progress of a played generated task', async () => {
    const { env, task } = await withTask();
    const session = start(env, task);
    env.services.practice.submitAnswers(session.id, answers(task, P2_ANSWERS));
    env.services.practice.finishSession(session.id);
    expect(env.services.content.getTask(task.id).progress).toEqual({ status: 'completed', bestScore: 8, maxScore: 8, sessions: 1 });
  });
});
