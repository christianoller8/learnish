import { describe, expect, it } from 'vitest';
import { GRADES, dueLabel, gradeDays, initialState, sessionReducer, summarize } from './session.js';

const card = (id, extra = {}) => ({ card: { id, front: id, back: `${id}-back` }, srs: null, isNew: true, ...extra });

describe('gradeDays (Leitner, ARCHITECTURE §6.8)', () => {
  it('schedules a new card by grade', () => {
    expect(GRADES.map((g) => gradeDays(g.value, null))).toEqual([0, 1, 3, 7]);
  });
  it('schedules a card in box 3', () => {
    const srs = { box: 3 };
    expect(gradeDays('again', srs)).toBe(0);
    expect(gradeDays('hard', srs)).toBe(3); // floor(7 / 2)
    expect(gradeDays('good', srs)).toBe(14);
    expect(gradeDays('easy', srs)).toBe(30);
  });
  it('caps at box 6 and never goes below one day for hard', () => {
    expect(gradeDays('easy', { box: 6 })).toBe(60);
    expect(gradeDays('good', { box: 6 })).toBe(60);
    expect(gradeDays('hard', { box: 1 })).toBe(1);
  });
});

describe('dueLabel', () => {
  it('speaks of today, tomorrow and n days', () => {
    expect(dueLabel(0)).toBe('hoy');
    expect(dueLabel(1)).toBe('mañana');
    expect(dueLabel(3)).toBe('en 3 días');
  });
});

describe('sessionReducer', () => {
  const start = () => initialState([card('a'), card('b'), card('c')]);

  it('starts on the first card, face up', () => {
    const s = start();
    expect(s).toMatchObject({ index: 0, flipped: false, done: false });
  });

  it('flips and flips back', () => {
    let s = sessionReducer(start(), { type: 'flip' });
    expect(s.flipped).toBe(true);
    s = sessionReducer(s, { type: 'flip' });
    expect(s.flipped).toBe(false);
  });

  it('does not grade a card that has not been flipped', () => {
    const s = start();
    expect(sessionReducer(s, { type: 'grade', grade: 'good', requeue: false, xp: 2 })).toBe(s);
  });

  it('grades, advances and turns the next card face up again', () => {
    let s = sessionReducer(start(), { type: 'flip' });
    s = sessionReducer(s, { type: 'grade', grade: 'good', requeue: false, xp: 2 });
    expect(s).toMatchObject({ index: 1, flipped: false, xp: 2, done: false });
    expect(s.results).toEqual([{ cardId: 'a', grade: 'good' }]);
  });

  it('requeues an "again" card once per session and no more', () => {
    let s = sessionReducer(start(), { type: 'flip' });
    s = sessionReducer(s, { type: 'grade', grade: 'again', requeue: true, xp: 2 });
    expect(s.queue.map((c) => c.card.id)).toEqual(['a', 'b', 'c', 'a']);
    // Answer the rest, then "a" again: the server asks to requeue again but the session does not.
    for (let i = 0; i < 2; i += 1) {
      s = sessionReducer(s, { type: 'flip' });
      s = sessionReducer(s, { type: 'grade', grade: 'good', requeue: false, xp: 2 });
    }
    s = sessionReducer(s, { type: 'flip' });
    s = sessionReducer(s, { type: 'grade', grade: 'again', requeue: true, xp: 2 });
    expect(s.queue).toHaveLength(4);
    expect(s.done).toBe(true);
  });

  it('is done after the last card', () => {
    let s = initialState([card('a')]);
    s = sessionReducer(s, { type: 'flip' });
    s = sessionReducer(s, { type: 'grade', grade: 'easy', requeue: false, xp: 2 });
    expect(s.done).toBe(true);
    expect(sessionReducer(s, { type: 'flip' })).toBe(s);
  });

  it('an empty queue is done from the start', () => {
    expect(initialState([]).done).toBe(true);
  });
});

describe('summarize', () => {
  it('counts grades and keeps the cards that needed another pass', () => {
    const s = {
      results: [
        { cardId: 'a', grade: 'again' },
        { cardId: 'b', grade: 'good' },
        { cardId: 'a', grade: 'good' },
        { cardId: 'c', grade: 'easy' },
      ],
      xp: 8,
    };
    expect(summarize(s)).toEqual({ total: 4, unique: 3, byGrade: { again: 1, hard: 0, good: 2, easy: 1 }, struggled: ['a'], xp: 8 });
  });
});
