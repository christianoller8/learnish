import { describe, expect, it } from 'vitest';
import { makeEnv } from './helpers.js';

const codeOf = async (fn) => {
  try {
    await fn();
  } catch (error) {
    return error.code;
  }
  return null;
};

function failQuestion(env, n = 2) {
  const { session } = env.services.practice.createSession({ taskId: 'rue-p2-001', mode: 'practice' });
  env.services.practice.submitAnswers(session.id, [{ questionId: `rue-p2-001.${n}`, response: { text: 'wrong' } }]);
}

describe('ReviewService: review sessions', () => {
  it('reuses one session for many answers and leaves the task unseen', () => {
    const env = makeEnv();
    // Fail two questions of a task that has no practice session of its own: seed via cards.
    const { session } = env.services.practice.createSession({ taskId: 'rue-p2-001', mode: 'practice' });
    env.services.practice.submitAnswers(session.id, [{ questionId: 'rue-p2-001.2', response: { text: 'wrong' } }, { questionId: 'rue-p2-001.3', response: { text: 'wrong' } }]);
    env.clock.advanceDays(1);
    const sessionsBefore = env.adapters.attempts.practiceTypeStats().find((r) => r.type === 'rue.p2');
    for (const item of env.services.review.errorQueue(20).items) env.services.review.answerError(item.cardId, { text: 'wrong' });
    const reviewSessions = [1, 2, 3, 4].map((id) => env.adapters.attempts.getSession(id)).filter((s) => s?.mode === 'review');
    expect(reviewSessions).toHaveLength(1);
    expect(reviewSessions[0].finishedAt).toBeNull();
    expect(env.adapters.attempts.practiceTypeStats().find((r) => r.type === 'rue.p2').unseenTasks).toBe(sessionsBefore.unseenTasks);
    expect(env.adapters.attempts.taskProgress(['rue-p2-001'])[0].sessions).toBe(1);
  });

  it('answering an error card keeps a task with no practice session unseen', () => {
    const env = makeEnv();
    const day = env.clock.today();
    env.adapters.srs.upsert({ kind: 'error', refId: 'rue-p2-001.2', box: 1, dueDay: day, createdAt: env.clock.now(), createdDay: day });
    const stats = () => env.adapters.attempts.practiceTypeStats().find((r) => r.type === 'rue.p2');
    const before = stats();
    expect(before.unseenTasks).toBe(before.totalTasks);
    const [item] = env.services.review.errorQueue(20).items;
    env.services.review.answerError(item.cardId, { text: 'wrong' });
    expect(env.adapters.attempts.getSession(1).mode).toBe('review');
    expect(stats().unseenTasks).toBe(before.totalTasks);
    expect(env.adapters.attempts.nextPracticeTask('rue.p2')).toBe('rue-p2-001');
  });

  it('opens a new session only when the question was already answered in the current one', () => {
    const env = makeEnv();
    failQuestion(env);
    env.clock.advanceDays(1);
    const [first] = env.services.review.errorQueue(20).items;
    env.services.review.answerError(first.cardId, { text: 'wrong' });
    env.clock.advanceDays(1);
    env.services.review.answerError(first.cardId, { text: 'wrong' });
    expect([1, 2, 3].map((id) => env.adapters.attempts.getSession(id)).filter((s) => s?.mode === 'review')).toHaveLength(2);
  });
});

describe('ReviewService: error cards', () => {
  it('has nothing to review at the start', () => {
    const env = makeEnv();
    expect(env.services.review.summary()).toEqual({
      errors: { due: 0, active: 0, retired: 0 },
      vocab: { due: 0, newAvailable: 5, learning: 0, total: 5 },
    });
    expect(env.services.review.errorQueue(20)).toEqual({ items: [] });
  });

  it('a failed question is due the next day', () => {
    const env = makeEnv();
    failQuestion(env);
    expect(env.services.review.summary().errors).toEqual({ due: 0, active: 1, retired: 0 });
    env.clock.advanceDays(1);
    expect(env.services.review.summary().errors).toEqual({ due: 1, active: 1, retired: 0 });
    const { items } = env.services.review.errorQueue(20);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ box: 1, dueDay: '2026-11-06', reviewMode: 'item', questionId: 'rue-p2-001.2', taskId: 'rue-p2-001', taskType: 'rue.p2', taskTitle: 'A day out with the cousins' });
    expect(items[0].context).toEqual({ kind: 'gap-text', sentence: 'She has lived in the city {{2}} 2015, but she still misses the village.' });
  });

  it('a correct scheduled review moves the card up and gives review XP', () => {
    const env = makeEnv();
    failQuestion(env);
    env.clock.advanceDays(1);
    const [{ cardId }] = env.services.review.errorQueue(20).items;
    const { result, card, rewards } = env.services.review.answerError(cardId, { text: 'since' });
    expect(result).toMatchObject({ score: 1, correct: true, isFirstAttempt: false, questionId: 'rue-p2-001.2' });
    expect(card).toEqual({ box: 2, dueDay: '2026-11-09', retired: false });
    expect(rewards.items.find((i) => i.source === 'question_review').amount).toBe(4);
    expect(env.adapters.studyDays.get('2026-11-06')).toMatchObject({ reviewCount: 1 });
    expect(env.adapters.studyDays.get('2026-11-06').minutes).toBeCloseTo(0.5);
    expect(env.services.review.summary().errors.due).toBe(0);
  });

  it('a wrong review sends the card back to box 1', () => {
    const env = makeEnv();
    failQuestion(env);
    env.clock.advanceDays(1);
    const [{ cardId }] = env.services.review.errorQueue(20).items;
    const { card, rewards } = env.services.review.answerError(cardId, { text: 'nope' });
    expect(card).toEqual({ box: 1, dueDay: '2026-11-07', retired: false });
    expect(env.adapters.srs.getById(cardId).lapses).toBe(1);
    expect(rewards.items.find((i) => i.source === 'question_review').amount).toBe(1);
  });

  it('retires a card after a correct answer in box 4', () => {
    const env = makeEnv();
    failQuestion(env);
    let day = 1;
    for (let box = 1; box <= 4; box += 1) {
      env.clock.advanceDays(day);
      const [{ cardId }] = env.services.review.errorQueue(20).items;
      var { card } = env.services.review.answerError(cardId, { text: 'since' });
      day = 15;
    }
    expect(card.retired).toBe(true);
    expect(env.services.review.summary().errors).toEqual({ due: 0, active: 0, retired: 1 });
  });

  it('rejects answers for unknown, not due or retired cards', async () => {
    const env = makeEnv();
    failQuestion(env);
    const card = env.adapters.srs.get('error', 'rue-p2-001.2');
    expect(await codeOf(() => env.services.review.answerError(card.id, { text: 'since' }))).toBe('CONFLICT');
    expect(await codeOf(() => env.services.review.answerError(999, { text: 'since' }))).toBe('NOT_FOUND');
    env.adapters.srs.upsert({ kind: 'error', refId: 'rue-p2-001.2', box: 1, retired: true, createdAt: 0, createdDay: '2026-11-05' });
    env.clock.advanceDays(2);
    expect(await codeOf(() => env.services.review.answerError(card.id, { text: 'since' }))).toBe('CONFLICT');
  });

  it('does not make the review answer count as a completed task', () => {
    const env = makeEnv();
    failQuestion(env);
    env.clock.advanceDays(1);
    const [{ cardId }] = env.services.review.errorQueue(20).items;
    env.services.review.answerError(cardId, { text: 'since' });
    expect(env.adapters.attempts.taskProgress(['rue-p2-001'])[0].completedSessions).toBe(0);
  });

  it('skips cards whose question disappeared from the content', () => {
    const env = makeEnv();
    env.adapters.srs.upsert({ kind: 'error', refId: 'gone.1', box: 1, dueDay: '2026-11-01', createdAt: 0, createdDay: '2026-11-01' });
    expect(env.services.review.errorQueue(20).items).toEqual([]);
  });

  it('a review of a task (mode review) updates the card of an answered question', () => {
    const env = makeEnv();
    failQuestion(env, 2);
    env.clock.advanceDays(1);
    const { session } = env.services.practice.createSession({ taskId: 'rue-p2-001', mode: 'review' });
    env.services.practice.submitAnswers(session.id, [{ questionId: 'rue-p2-001.2', response: { text: 'since' } }]);
    expect(env.adapters.srs.get('error', 'rue-p2-001.2')).toMatchObject({ box: 2, dueDay: '2026-11-09' });
  });
});

describe('ReviewService: vocabulary', () => {
  it('lists the decks and cards', () => {
    const env = makeEnv();
    expect(env.services.review.decks()).toEqual({ items: [{ deck: 'phrasal-verbs', title: 'Phrasal verbs', titleEs: 'Verbos compuestos', descriptionEs: 'Phrasal verbs frecuentes en el examen B2 First.', total: 5, newAvailable: 5, due: 0, learned: 0 }] });
    const { items } = env.services.review.cards('phrasal-verbs');
    expect(items).toHaveLength(5);
    expect(items[0]).toMatchObject({ card: { id: 'pv-001' }, srs: null });
  });

  it('offers new cards up to the daily limit', () => {
    const env = makeEnv();
    const { items } = env.services.review.queue({ limit: 30, newLimit: 3 });
    expect(items.map((i) => [i.card.id, i.isNew])).toEqual([['pv-001', true], ['pv-002', true], ['pv-003', true]]);
    expect(env.services.review.queue({ deck: 'nope', limit: 30, newLimit: 3 }).items).toEqual([]);
  });

  it('grades a new card, pays XP and schedules it', () => {
    const env = makeEnv();
    const { srs, requeue, rewards } = env.services.review.gradeCard('pv-001', 'good');
    expect(srs).toEqual({ box: 2, dueDay: '2026-11-08' });
    expect(requeue).toBe(false);
    expect(rewards.items.find((i) => i.source === 'flashcard_review').amount).toBe(2);
    expect(env.adapters.studyDays.get('2026-11-05')).toMatchObject({ vocabReviews: 1 });
    expect(env.services.review.summary().vocab).toEqual({ due: 0, newAvailable: 4, learning: 1, total: 5 });
  });

  it('again keeps the card due today and asks to repeat it once', () => {
    const env = makeEnv();
    const { srs, requeue } = env.services.review.gradeCard('pv-002', 'again');
    expect(srs).toEqual({ box: 1, dueDay: '2026-11-05' });
    expect(requeue).toBe(true);
    const { items } = env.services.review.queue({ limit: 30, newLimit: 0 });
    expect(items.map((i) => i.card.id)).toEqual(['pv-002']);
    expect(items[0]).toMatchObject({ isNew: false, srs: { box: 1 } });
  });

  it('puts due cards before new ones', () => {
    const env = makeEnv();
    env.services.review.gradeCard('pv-004', 'again');
    const ids = env.services.review.queue({ limit: 30, newLimit: 2 }).items.map((i) => i.card.id);
    expect(ids).toEqual(['pv-004', 'pv-001', 'pv-002']);
  });

  it('stops offering new cards after 10 a day', () => {
    const env = makeEnv();
    expect(env.services.review.summary().vocab.newAvailable).toBe(5);
    for (const id of ['pv-001', 'pv-002', 'pv-003', 'pv-004', 'pv-005']) env.services.review.gradeCard(id, 'good');
    expect(env.services.review.summary().vocab.newAvailable).toBe(0);
  });

  it('compresses due dates before the exam', () => {
    const env = makeEnv();
    env.adapters.profile.update({ examDate: '2026-11-08' }, env.clock.now());
    expect(env.services.review.gradeCard('pv-001', 'easy').srs.dueDay).toBe('2026-11-07');
  });

  it('grades again and rejects unknown cards', async () => {
    const env = makeEnv();
    env.services.review.gradeCard('pv-001', 'good');
    env.clock.advanceDays(3);
    expect(env.services.review.gradeCard('pv-001', 'good').srs.box).toBe(3);
    expect(await codeOf(() => env.services.review.gradeCard('nope', 'good'))).toBe('NOT_FOUND');
  });
});
