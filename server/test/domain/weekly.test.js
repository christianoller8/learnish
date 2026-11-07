import { describe, expect, it } from 'vitest';
import { localDayOf } from '../../src/domain/dates.js';
import { lastFinishedWeek, weekHeadlineEs, weekRangeEs } from '../../src/domain/weekly.js';

describe('localDayOf', () => {
  it('is the local calendar day of an epoch', () => {
    expect(localDayOf(new Date(2026, 10, 5, 23, 59).getTime())).toBe('2026-11-05');
    expect(localDayOf(new Date(2026, 10, 6, 0, 1).getTime())).toBe('2026-11-06');
  });
});

describe('lastFinishedWeek', () => {
  it('is the Monday before the current week', () => {
    expect(lastFinishedWeek('2026-11-05')).toBe('2026-10-26'); // Thursday
    expect(lastFinishedWeek('2026-11-02')).toBe('2026-10-26'); // Monday
    expect(lastFinishedWeek('2026-11-08')).toBe('2026-10-26'); // Sunday: the week is not over yet
  });
});

describe('weekRangeEs', () => {
  it('shares the month when the week does not cross one', () => {
    expect(weekRangeEs('2026-11-02')).toBe('del 2 al 8 de noviembre');
  });
  it('names both months when it crosses one', () => {
    expect(weekRangeEs('2026-10-26')).toBe('del 26 de octubre al 1 de noviembre');
  });
  it('names the year when the week crosses it', () => {
    expect(weekRangeEs('2026-12-28')).toBe('del 28 de diciembre de 2026 al 3 de enero de 2027');
  });
});

describe('weekHeadlineEs', () => {
  const base = { weekStart: '2026-11-02', studiedDays: 5, xp: 1240, accuracy: 0.72, previousAccuracy: 0.68 };

  it('says days, XP, accuracy and the change in points', () => {
    expect(weekHeadlineEs(base)).toBe('Semana del 2 al 8 de noviembre: 5 días de estudio, 1240 XP y 72 % de acierto (+4 puntos).');
  });

  it('shows a drop with a minus sign and a single point in the singular', () => {
    expect(weekHeadlineEs({ ...base, previousAccuracy: 0.8 })).toContain('(-8 puntos)');
    expect(weekHeadlineEs({ ...base, previousAccuracy: 0.71 })).toContain('(+1 punto)');
    expect(weekHeadlineEs({ ...base, previousAccuracy: 0.72 })).toContain('(+0 puntos)');
  });

  it('skips the comparison without a previous week', () => {
    expect(weekHeadlineEs({ ...base, previousAccuracy: null })).toBe('Semana del 2 al 8 de noviembre: 5 días de estudio, 1240 XP y 72 % de acierto.');
  });

  it('skips the accuracy without answers', () => {
    expect(weekHeadlineEs({ ...base, accuracy: null })).toBe('Semana del 2 al 8 de noviembre: 5 días de estudio y 1240 XP.');
  });

  it('uses the singular for one day and groups big numbers in es-ES', () => {
    expect(weekHeadlineEs({ ...base, studiedDays: 1, xp: 12345, accuracy: null })).toBe('Semana del 2 al 8 de noviembre: 1 día de estudio y 12.345 XP.');
  });

  it('handles an empty week', () => {
    expect(weekHeadlineEs({ ...base, studiedDays: 0, xp: 0, accuracy: null, previousAccuracy: null })).toBe('Semana del 2 al 8 de noviembre: 0 días de estudio y 0 XP.');
  });
});
