// Leitner scheduling (ARCHITECTURE §6.8). Pure: dates in, dates out.
import { addDays, daysBetween } from './dates.js';

export const VOCAB_INTERVALS = [1, 3, 7, 14, 30, 60];
export const ERROR_INTERVALS = [1, 3, 7, 14];
export const NEW_VOCAB_PER_DAY = 10;

/**
 * Compression by exam date: with an exam later than tomorrow, no card is due after the eve of
 * the exam (never before tomorrow).
 */
export function capDue(dueDay, today, examDate) {
  if (!examDate || daysBetween(today, examDate) < 2) return dueDay;
  const tomorrow = addDays(today, 1);
  const eve = addDays(examDate, -1);
  const cap = eve > tomorrow ? eve : tomorrow;
  return dueDay > cap ? cap : dueDay;
}

/** A wrong answer in any mode creates, reactivates or resets the error card. */
export function scheduleErrorAfterWrong(card, today) {
  return { box: 1, dueDay: addDays(today, 1), retired: false, lapses: card ? card.lapses + 1 : 0 };
}

/**
 * Scheduled review of an error card.
 * @param {{ box: number, lapses: number, dueDay?: string }} card
 */
export function scheduleErrorReview(card, correct, { today, examDate }) {
  if (!correct) return scheduleErrorAfterWrong(card, today);
  if (card.box >= ERROR_INTERVALS.length) {
    return { box: card.box, dueDay: card.dueDay ?? today, retired: true, lapses: card.lapses };
  }
  const box = card.box + 1;
  const dueDay = capDue(addDays(today, ERROR_INTERVALS[box - 1]), today, examDate);
  return { box, dueDay, retired: false, lapses: card.lapses };
}

/**
 * Grade of a vocabulary card. `card` is null for a card never seen.
 * @param {{ box: number, lapses: number }|null} card
 * @param {'again'|'hard'|'good'|'easy'} grade
 * @returns {{ box: number, dueDay: string, lapses: number, requeue: boolean }}
 */
export function scheduleVocab(card, grade, { today, examDate }) {
  const lapses = card ? card.lapses : 0;
  const due = (days) => capDue(addDays(today, days), today, examDate);
  const interval = (box) => VOCAB_INTERVALS[box - 1];

  if (grade === 'again') return { box: 1, dueDay: today, lapses: card ? lapses + 1 : 0, requeue: true };
  if (grade === 'hard') {
    if (!card) return { box: 1, dueDay: due(1), lapses, requeue: false };
    return { box: card.box, dueDay: due(Math.max(1, Math.floor(interval(card.box) / 2))), lapses, requeue: false };
  }
  if (grade === 'good') {
    if (!card) return { box: 2, dueDay: due(3), lapses, requeue: false };
    const box = Math.min(card.box + 1, 6);
    return { box, dueDay: due(interval(box)), lapses, requeue: false };
  }
  if (grade === 'easy') {
    if (!card) return { box: 3, dueDay: due(7), lapses, requeue: false };
    const box = Math.min(card.box + 2, 6);
    return { box, dueDay: due(interval(box)), lapses, requeue: false };
  }
  throw new Error(`Unknown grade "${grade}"`);
}

export function isDue(card, today) {
  return !card.retired && card.dueDay <= today;
}

/** Due cards first by due day, then by box (a copy; the input is not modified). */
export function sortDue(cards) {
  return [...cards].sort((a, b) => (a.dueDay < b.dueDay ? -1 : a.dueDay > b.dueDay ? 1 : a.box - b.box));
}

export function newVocabAllowance(createdToday) {
  return Math.max(0, NEW_VOCAB_PER_DAY - createdToday);
}
