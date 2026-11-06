import { describe, expect, it } from 'vitest';
import { MINUTES, buildWeek, mockPaperMinutes, sessionMinutes, writingMinutes } from '../../src/domain/week.js';

describe('estimated study minutes (ARCHITECTURE §6.14)', () => {
  it('practice sessions: elapsed minutes clamped to 0.5-30', () => {
    expect(sessionMinutes(0, 10_000)).toBe(0.5);
    expect(sessionMinutes(0, 5 * 60_000)).toBe(5);
    expect(sessionMinutes(0, 90 * 60_000)).toBe(30);
    expect(sessionMinutes(100, 50)).toBe(0.5);
  });

  it('writing: elapsed minutes clamped to 1-60', () => {
    expect(writingMinutes(0, 10_000)).toBe(1);
    expect(writingMinutes(0, 25 * 60_000)).toBe(25);
    expect(writingMinutes(0, 5 * 3_600_000)).toBe(60);
  });

  it('mock paper: paper minutes minus the minutes left', () => {
    expect(mockPaperMinutes(75, 15 * 60_000)).toBe(60);
    expect(mockPaperMinutes(75, 0)).toBe(75);
    expect(mockPaperMinutes(75, 99 * 60_000)).toBe(0);
  });

  it('has fixed values for the other activities', () => {
    expect(MINUTES).toEqual({ errorReview: 0.5, vocabCard: 0.15, speakingAssessment: 6, theoryRead: 5 });
  });
});

describe('buildWeek', () => {
  const row = (day, patch) => ({ day, xp: 0, tasksCompleted: 0, vocabReviews: 0, minutes: 0, goalMet: false, legacy: false, ...patch });

  it('lists Monday to Sunday of the current week with totals', () => {
    const week = buildWeek('2026-11-05', [
      row('2026-11-02', { xp: 30, tasksCompleted: 2, vocabReviews: 10, minutes: 12.5 }),
      row('2026-11-04', { xp: 80, goalMet: true, tasksCompleted: 1, vocabReviews: 5, minutes: 20 }),
      row('2026-10-30', { xp: 99, tasksCompleted: 9, minutes: 99 }),
    ]);
    expect(week.from).toBe('2026-11-02');
    expect(week.to).toBe('2026-11-08');
    expect(week.days).toEqual([
      { date: '2026-11-02', studied: true, goalMet: false },
      { date: '2026-11-03', studied: false, goalMet: false },
      { date: '2026-11-04', studied: true, goalMet: true },
      { date: '2026-11-05', studied: false, goalMet: false },
      { date: '2026-11-06', studied: false, goalMet: false },
      { date: '2026-11-07', studied: false, goalMet: false },
      { date: '2026-11-08', studied: false, goalMet: false },
    ]);
    expect(week.tasksCompleted).toBe(3);
    expect(week.vocabReviews).toBe(15);
    expect(week.studyMinutes).toBe(32.5);
  });

  it('counts imported legacy days as studied', () => {
    expect(buildWeek('2026-11-05', [row('2026-11-03', { legacy: true })]).days[1].studied).toBe(true);
  });

  it('is all zeros without data', () => {
    expect(buildWeek('2026-11-08', [])).toMatchObject({ from: '2026-11-02', to: '2026-11-08', tasksCompleted: 0, vocabReviews: 0, studyMinutes: 0 });
  });
});
