// ReviewService: error cards and vocabulary (Leitner, ARCHITECTURE §6.8).
import { isDue, newVocabAllowance, scheduleVocab } from '../domain/srs.js';
import { MINUTES } from '../domain/week.js';
import { idempotencyKey, xpFor } from '../domain/xp.js';
import { recordAnswer } from './attempt-recorder.js';
import { conflict, notFound } from './common.js';

const MANY = 100_000;

export function createReviewService({ adapters, clock, gamification }) {
  const { uow, content, attempts, srs, profile } = adapters;

  const whenNow = () => ({ now: clock.now(), day: clock.today(), examDate: profile.get().examDate });
  const flat = (card) => ({ id: card.id, deck: card.deck, ...card.payload });
  const srsView = (row) => (row ? { box: row.box, dueDay: row.dueDay, retired: row.retired } : null);

  function unseenCards(deck) {
    const seen = new Set(srs.listRefIds('vocab'));
    return content.listVocabCards(deck).filter((card) => !seen.has(card.id));
  }

  function summary() {
    const today = clock.today();
    const errors = srs.summary('error', today);
    const vocab = srs.summary('vocab', today);
    const allowance = newVocabAllowance(srs.countCreatedOn('vocab', today));
    return {
      errors: { due: errors.due, active: errors.total - errors.retired, retired: errors.retired },
      vocab: {
        due: vocab.due,
        newAvailable: Math.min(unseenCards().length, allowance),
        learning: vocab.total - vocab.retired,
        total: content.listVocabCards().length,
      },
    };
  }

  function errorQueue(limit) {
    const items = [];
    for (const card of srs.listDue('error', clock.today(), MANY)) {
      const question = content.getQuestion(card.refId);
      const task = question && content.getTask(question.taskId);
      if (!question || !task) continue;
      items.push({
        cardId: card.id,
        box: card.box,
        dueDay: card.dueDay,
        reviewMode: question.reviewMode,
        questionId: question.id,
        taskId: task.id,
        taskType: task.type,
        taskTitle: task.title,
        context: question.context,
      });
      if (items.length >= limit) break;
    }
    return { items };
  }

  function answerError(cardId, response) {
    return uow.transaction(() => {
      const card = srs.getById(cardId);
      if (!card || card.kind !== 'error') throw notFound('No existe esa tarjeta de error.');
      const when = whenNow();
      if (card.retired || !isDue(card, when.day)) throw conflict('Esta tarjeta no toca repasarla ahora.');
      const question = content.getQuestion(card.refId);
      const task = question && content.getTask(question.taskId);
      if (!question || !task) throw notFound('La pregunta de esta tarjeta ya no existe.');
      // Review answers hang from one shared session that is never finished: they must not count as a
      // completed task nor mark it as seen. A new one is only needed when this question is already in it.
      const latest = attempts.latestReviewSession();
      const sessionId = latest && !attempts.getSessionAttempt(latest.id, question.id)
        ? latest.id
        : attempts.createSession({ taskId: task.id, mode: 'review', examSessionId: null, questionCount: 0, startedAt: when.now });
      const recorded = recordAnswer(adapters, when, { sessionId, mode: 'review', task, question, response });
      const rewards = gamification.apply({ ...when, reviews: 1, minutes: MINUTES.errorReview }, [recorded.item]);
      const after = srs.getById(cardId);
      return { result: recorded.dto, card: { box: after.box, dueDay: after.dueDay, retired: after.retired }, rewards };
    });
  }

  function decks() {
    const today = clock.today();
    const allowance = newVocabAllowance(srs.countCreatedOn('vocab', today));
    const states = new Map(srs.listDue('vocab', today, MANY).map((c) => [c.refId, c]));
    return {
      items: content.listDecks().map((deck) => {
        const cards = content.listVocabCards(deck.id);
        const learned = cards.filter((card) => (srs.get('vocab', card.id)?.box ?? 0) >= 3).length;
        return {
          deck: deck.id,
          title: deck.title,
          titleEs: deck.payload.titleEs,
          descriptionEs: deck.payload.descriptionEs,
          total: cards.length,
          newAvailable: Math.min(unseenCards(deck.id).length, allowance),
          due: cards.filter((card) => states.has(card.id)).length,
          learned,
        };
      }),
    };
  }

  function cards(deck) {
    return { items: content.listVocabCards(deck).map((card) => ({ card: flat(card), srs: srsView(srs.get('vocab', card.id)) })) };
  }

  function queue({ deck, limit, newLimit }) {
    const today = clock.today();
    const items = [];
    for (const row of srs.listDue('vocab', today, MANY)) {
      const card = content.getVocabCard(row.refId);
      if (!card || (deck && card.deck !== deck)) continue;
      items.push({ card: flat(card), srs: { box: row.box, dueDay: row.dueDay }, isNew: false });
      if (items.length >= limit) return { items };
    }
    const room = Math.min(newLimit, newVocabAllowance(srs.countCreatedOn('vocab', today)), limit - items.length);
    for (const card of unseenCards(deck).slice(0, Math.max(0, room))) items.push({ card: flat(card), srs: null, isNew: true });
    return { items };
  }

  function gradeCard(cardId, grade) {
    return uow.transaction(() => {
      const card = content.getVocabCard(cardId);
      if (!card) throw notFound('No existe esa tarjeta.');
      const when = whenNow();
      const existing = srs.get('vocab', cardId);
      const next = scheduleVocab(existing, grade, { today: when.day, examDate: when.examDate });
      const saved = srs.upsert({
        kind: 'vocab',
        refId: cardId,
        box: next.box,
        dueDay: next.dueDay,
        retired: false,
        lapses: next.lapses,
        reviews: (existing?.reviews ?? 0) + 1,
        lastReviewedAt: when.now,
        createdAt: when.now,
        createdDay: when.day,
      });
      const reviewId = srs.insertReview({ cardId: saved.id, kind: 'vocab', grade, boxBefore: existing?.box ?? 0, boxAfter: next.box, reviewedAt: when.now, dayKey: when.day });
      const item = { ...xpFor('flashcard_review'), refType: 'srs_review', refId: reviewId, idempotencyKey: idempotencyKey('flashcard', reviewId) };
      const rewards = gamification.apply({ ...when, vocabReviews: 1, minutes: MINUTES.vocabCard }, [item]);
      return { srs: { box: next.box, dueDay: next.dueDay }, requeue: next.requeue, rewards };
    });
  }

  return { summary, errorQueue, answerError, decks, cards, queue, gradeCard };
}
