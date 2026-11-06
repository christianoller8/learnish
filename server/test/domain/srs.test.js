import { describe, expect, it } from 'vitest';
import { ERROR_INTERVALS, NEW_VOCAB_PER_DAY, VOCAB_INTERVALS, capDue, isDue, newVocabAllowance, scheduleErrorAfterWrong, scheduleErrorReview, scheduleVocab, sortDue } from '../../src/domain/srs.js';

const TODAY = '2026-11-05';
const opts = { today: TODAY, examDate: null };

describe('constants', () => {
  it('uses the intervals of ARCHITECTURE §6.8', () => {
    expect(VOCAB_INTERVALS).toEqual([1, 3, 7, 14, 30, 60]);
    expect(ERROR_INTERVALS).toEqual([1, 3, 7, 14]);
    expect(NEW_VOCAB_PER_DAY).toBe(10);
  });
});

describe('error cards: a wrong answer', () => {
  it('creates a card in box 1 that is due tomorrow', () => {
    expect(scheduleErrorAfterWrong(null, TODAY)).toEqual({ box: 1, dueDay: '2026-11-06', retired: false, lapses: 0 });
  });

  it('reactivates a retired card and counts a lapse', () => {
    expect(scheduleErrorAfterWrong({ box: 4, retired: true, lapses: 1 }, TODAY)).toEqual({ box: 1, dueDay: '2026-11-06', retired: false, lapses: 2 });
  });

  it('sends an active card back to box 1 and counts a lapse', () => {
    expect(scheduleErrorAfterWrong({ box: 3, retired: false, lapses: 0 }, TODAY)).toEqual({ box: 1, dueDay: '2026-11-06', retired: false, lapses: 1 });
  });
});

describe('error cards: scheduled review', () => {
  it('moves up one box and uses the interval of the new box', () => {
    expect(scheduleErrorReview({ box: 1, lapses: 0 }, true, opts)).toEqual({ box: 2, dueDay: '2026-11-08', retired: false, lapses: 0 });
    expect(scheduleErrorReview({ box: 2, lapses: 0 }, true, opts)).toEqual({ box: 3, dueDay: '2026-11-12', retired: false, lapses: 0 });
    expect(scheduleErrorReview({ box: 3, lapses: 0 }, true, opts)).toEqual({ box: 4, dueDay: '2026-11-19', retired: false, lapses: 0 });
  });

  it('retires the card after a correct answer in box 4', () => {
    expect(scheduleErrorReview({ box: 4, lapses: 2, dueDay: '2026-11-05' }, true, opts)).toEqual({ box: 4, dueDay: '2026-11-05', retired: true, lapses: 2 });
  });

  it('goes back to box 1 after a wrong answer', () => {
    expect(scheduleErrorReview({ box: 3, lapses: 0 }, false, opts)).toEqual({ box: 1, dueDay: '2026-11-06', retired: false, lapses: 1 });
  });

  it('compresses the due date before the exam', () => {
    const exam = { today: TODAY, examDate: '2026-11-10' };
    expect(scheduleErrorReview({ box: 3, lapses: 0 }, true, exam).dueDay).toBe('2026-11-09');
  });
});

describe('capDue: compression by exam date', () => {
  it('leaves dates alone without an exam date or when it is tomorrow or earlier', () => {
    expect(capDue('2026-12-30', TODAY, null)).toBe('2026-12-30');
    expect(capDue('2026-12-30', TODAY, '2026-11-06')).toBe('2026-12-30');
    expect(capDue('2026-12-30', TODAY, '2026-11-01')).toBe('2026-12-30');
  });

  it('cuts to the eve of the exam', () => {
    expect(capDue('2026-12-30', TODAY, '2026-11-20')).toBe('2026-11-19');
    expect(capDue('2026-11-18', TODAY, '2026-11-20')).toBe('2026-11-18');
    expect(capDue('2026-11-19', TODAY, '2026-11-20')).toBe('2026-11-19');
  });

  it('never goes before tomorrow', () => {
    expect(capDue('2026-11-30', TODAY, '2026-11-07')).toBe('2026-11-06');
  });

  it('keeps a card due today', () => {
    expect(capDue(TODAY, TODAY, '2026-11-20')).toBe(TODAY);
  });
});

describe('vocabulary: grading a new card', () => {
  it('again: box 1, due today, repeat once', () => {
    expect(scheduleVocab(null, 'again', opts)).toEqual({ box: 1, dueDay: TODAY, lapses: 0, requeue: true });
  });
  it('hard: box 1, due tomorrow', () => {
    expect(scheduleVocab(null, 'hard', opts)).toEqual({ box: 1, dueDay: '2026-11-06', lapses: 0, requeue: false });
  });
  it('good: box 2, due in 3 days', () => {
    expect(scheduleVocab(null, 'good', opts)).toEqual({ box: 2, dueDay: '2026-11-08', lapses: 0, requeue: false });
  });
  it('easy: box 3, due in 7 days', () => {
    expect(scheduleVocab(null, 'easy', opts)).toEqual({ box: 3, dueDay: '2026-11-12', lapses: 0, requeue: false });
  });
});

describe('vocabulary: grading a card in a box', () => {
  const card = (box, lapses = 0) => ({ box, lapses });

  it('again: box 1, due today, one more lapse', () => {
    expect(scheduleVocab(card(4, 1), 'again', opts)).toEqual({ box: 1, dueDay: TODAY, lapses: 2, requeue: true });
  });

  it('hard: stays in the box with half the interval, at least a day', () => {
    expect(scheduleVocab(card(1), 'hard', opts)).toMatchObject({ box: 1, dueDay: '2026-11-06' });
    expect(scheduleVocab(card(3), 'hard', opts)).toMatchObject({ box: 3, dueDay: '2026-11-08' });
    expect(scheduleVocab(card(6), 'hard', opts)).toMatchObject({ box: 6, dueDay: '2026-12-05' });
  });

  it('good: one box up with the interval of the new box', () => {
    expect(scheduleVocab(card(1), 'good', opts)).toMatchObject({ box: 2, dueDay: '2026-11-08' });
    expect(scheduleVocab(card(5), 'good', opts)).toMatchObject({ box: 6, dueDay: '2027-01-04' });
    expect(scheduleVocab(card(6), 'good', opts)).toMatchObject({ box: 6, dueDay: '2027-01-04' });
  });

  it('easy: two boxes up, capped at box 6', () => {
    expect(scheduleVocab(card(1), 'easy', opts)).toMatchObject({ box: 3, dueDay: '2026-11-12' });
    expect(scheduleVocab(card(5), 'easy', opts)).toMatchObject({ box: 6 });
    expect(scheduleVocab(card(6), 'easy', opts)).toMatchObject({ box: 6 });
  });

  it('keeps lapses unless the grade is again', () => {
    expect(scheduleVocab(card(2, 3), 'good', opts).lapses).toBe(3);
  });

  it('compresses due dates before the exam but not for again', () => {
    const exam = { today: TODAY, examDate: '2026-11-12' };
    expect(scheduleVocab(card(5), 'good', exam).dueDay).toBe('2026-11-11');
    expect(scheduleVocab(card(5), 'again', exam).dueDay).toBe(TODAY);
    expect(scheduleVocab(null, 'easy', exam).dueDay).toBe('2026-11-11');
  });

  it('rejects unknown grades', () => {
    expect(() => scheduleVocab(null, 'meh', opts)).toThrow(/Unknown grade/);
  });
});

describe('queues', () => {
  it('knows when a card is due', () => {
    expect(isDue({ retired: false, dueDay: TODAY }, TODAY)).toBe(true);
    expect(isDue({ retired: false, dueDay: '2026-11-01' }, TODAY)).toBe(true);
    expect(isDue({ retired: false, dueDay: '2026-11-06' }, TODAY)).toBe(false);
    expect(isDue({ retired: true, dueDay: '2026-11-01' }, TODAY)).toBe(false);
  });

  it('orders by due day, then box', () => {
    const cards = [{ id: 1, dueDay: '2026-11-04', box: 3 }, { id: 2, dueDay: '2026-11-03', box: 4 }, { id: 3, dueDay: '2026-11-04', box: 1 }];
    expect(sortDue(cards).map((c) => c.id)).toEqual([2, 3, 1]);
    expect(cards[0].id).toBe(1);
  });

  it('limits new vocabulary per day', () => {
    expect(newVocabAllowance(0)).toBe(10);
    expect(newVocabAllowance(4)).toBe(6);
    expect(newVocabAllowance(10)).toBe(0);
    expect(newVocabAllowance(15)).toBe(0);
  });
});
