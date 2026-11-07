import { describe, expect, it } from 'vitest';
import { barLayout, freezeLine, goalMetSummary, goalHint, niceMax, ringValue, streakLine, typeShort, weekDots, headline } from './dashboardUtils.js';

describe('typeShort', () => {
  it('keeps the part label only', () => {
    expect(typeShort('Parte 4 · Transformaciones con palabra clave')).toBe('Parte 4');
    expect(typeShort('Listening parte 1 · Extractos breves')).toBe('Listening parte 1');
    expect(typeShort('Writing')).toBe('Writing');
  });
});

describe('headline', () => {
  const base = { phase: 'foundation', today: '2026-11-05', examDate: '2027-03-13', focusLabel: 'Use of English', minutes: 25, firstTitle: 'Open cloze' };

  it('counts the days to the exam with the right plural', () => {
    expect(headline(base).title).toBe('Faltan 128 días.');
    expect(headline({ ...base, examDate: '2026-11-06', phase: 'final' }).title).toBe('Falta 1 día.');
  });
  it('writes the lead for each phase', () => {
    expect(headline(base).lead).toBe('Hoy toca reforzar Use of English. Tu plan dura 25 minutos.');
    expect(headline({ ...base, examDate: '2026-12-10', phase: 'consolidation' }).lead).toBe('Toca afianzar: Use of English y un repaso de errores.');
    expect(headline({ ...base, examDate: '2026-11-12', phase: 'final' }).lead).toBe('Recta final. Hoy, Open cloze.');
  });
  it('handles exam day, no date and a past date', () => {
    expect(headline({ ...base, examDate: '2026-11-05', phase: 'exam-day' })).toMatchObject({ title: 'Hoy es el examen.', kind: 'exam-day' });
    expect(headline({ ...base, examDate: null, phase: 'no-date' })).toMatchObject({ title: '¿Cuándo es tu examen?', kind: 'no-date' });
    const past = headline({ ...base, examDate: '2026-09-19', phase: 'no-date' });
    expect(past).toMatchObject({ kind: 'past', title: 'Tu examen fue el 19 de septiembre.', lead: '¿Tienes nueva fecha?' });
  });
  it('speaks of one minute in singular', () => {
    expect(headline({ ...base, minutes: 1 }).lead).toContain('1 minuto.');
  });
});

describe('weekDots', () => {
  const week = {
    days: ['02', '03', '04', '05', '06', '07', '08'].map((d, i) => ({ date: `2026-11-${d}`, studied: i < 3, goalMet: i < 2 })),
  };
  it('marks studied days, today and the future', () => {
    const dots = weekDots(week, '2026-11-04');
    expect(dots.map((d) => d.letter)).toEqual(['L', 'M', 'X', 'J', 'V', 'S', 'D']);
    expect(dots[0]).toMatchObject({ studied: true, goalMet: true, isToday: false, future: false });
    expect(dots[2]).toMatchObject({ studied: true, isToday: true, future: false });
    expect(dots[3]).toMatchObject({ studied: false, future: true });
  });
  it('returns nothing without a week', () => {
    expect(weekDots(undefined, '2026-11-04')).toEqual([]);
  });
  it('flags a day covered by a streak freeze, which is not a studied day', () => {
    const frozen = { days: week.days.map((d, i) => (i === 1 ? { ...d, studied: false, goalMet: false, frozen: true } : d)) };
    const dots = weekDots(frozen, '2026-11-04');
    expect(dots[1]).toMatchObject({ frozen: true, studied: false });
    expect(dots[0].frozen).toBe(false);
  });
});

describe('freezeLine', () => {
  const f = (over) => ({ available: 1, max: 2, nextAtStreak: 14, frozenDays: [], lastUsedDay: null, ...over });
  it('says how many are saved and when the next one arrives', () => {
    expect(freezeLine(f())).toBe('Protectores: 1 de 2. El siguiente, al llegar a 14 días.');
    expect(freezeLine(f({ available: 0, nextAtStreak: 7 }))).toBe('Protectores: 0 de 2. El siguiente, al llegar a 7 días.');
  });
  it('says so when the stock is full', () => {
    expect(freezeLine(f({ available: 2, nextAtStreak: null }))).toBe('Protectores: 2 de 2. Tienes el máximo.');
  });
  it('does not promise a date it does not have', () => {
    expect(freezeLine(f({ nextAtStreak: null }))).toBe('Protectores: 1 de 2.');
  });
  it('is empty without data', () => {
    expect(freezeLine(undefined)).toBe('');
  });
});

describe('goalHint and streakLine', () => {
  it('says how much is left, or that the goal is met', () => {
    expect(goalHint({ goalXp: 50, todayXp: 35, met: false, bonusXp: 15 })).toBe('Te faltan 15 XP para cumplir el objetivo.');
    expect(goalHint({ goalXp: 50, todayXp: 62, met: true, bonusXp: 15 })).toBe('Objetivo cumplido. Has ganado +15 XP extra.');
    expect(goalHint({ goalXp: 50, todayXp: 0, met: false, bonusXp: 15 })).toBe('Con 50 XP cumples el objetivo, por ejemplo con una tarea de práctica.');
  });
  it('writes the streak sentences', () => {
    expect(streakLine({ current: 13, studiedToday: true })).toEqual({ title: 'Racha de 13 días', hint: 'Vuelve mañana para llegar a 14.', lit: true });
    expect(streakLine({ current: 4, studiedToday: false })).toEqual({ title: 'Racha de 4 días', hint: 'Estudia hoy para no perderla.', lit: false });
    expect(streakLine({ current: 0, studiedToday: false })).toEqual({ title: 'Sin racha todavía', hint: 'Tu primera tarea de hoy la empieza.', lit: false });
    expect(streakLine({ current: 1, studiedToday: true }).title).toBe('Racha de 1 día');
  });
});

describe('ringValue', () => {
  it('is null without answers and the accuracy otherwise', () => {
    expect(ringValue({ accuracy: 0, count: 0 })).toBeNull();
    expect(ringValue({ accuracy: 0.724, count: 10 })).toBe(0.724);
  });
});

describe('niceMax', () => {
  it('rounds the axis top up to a friendly step and always includes the goal', () => {
    expect(niceMax(37, 50)).toBe(60);
    expect(niceMax(0, 50)).toBe(60);
    expect(niceMax(160, 50)).toBe(200);
    expect(niceMax(455, 50)).toBe(500);
  });
});

describe('barLayout', () => {
  const days = [
    { date: '2026-11-03', xp: 0 },
    { date: '2026-11-04', xp: 50 },
    { date: '2026-11-05', xp: 100 },
  ];
  const layout = barLayout({ days, width: 300, height: 200, goalXp: 50, today: '2026-11-05', padding: { top: 10, right: 20, bottom: 30, left: 20 } });

  it('scales bar heights to the axis and flags zero days and today', () => {
    expect(layout.max).toBe(120);
    expect(layout.bars).toHaveLength(3);
    const plotH = 200 - 10 - 30;
    expect(layout.bars[2].h).toBeCloseTo((100 / 120) * plotH, 5);
    expect(layout.bars[1].h).toBeCloseTo((50 / 120) * plotH, 5);
    expect(layout.bars[0]).toMatchObject({ isZero: true });
    expect(layout.bars[2].isToday).toBe(true);
    expect(layout.bars[2].y + layout.bars[2].h).toBeCloseTo(200 - 30, 5);
  });
  it('places the goal line at the goal value', () => {
    expect(layout.goalY).toBeCloseTo(200 - 30 - (50 / 120) * 160, 5);
  });
  it('keeps bars inside the plot area', () => {
    for (const bar of layout.bars) {
      expect(bar.x).toBeGreaterThanOrEqual(20);
      expect(bar.x + bar.w).toBeLessThanOrEqual(300 - 20);
    }
  });
});

describe('goalMetSummary', () => {
  it('counts goal days over the days with data', () => {
    const days = [
      { date: 'a', goalMet: true },
      { date: 'b', goalMet: false },
      { date: 'c', goalMet: true },
      { date: 'd', goalMet: true },
    ];
    expect(goalMetSummary(days)).toBe('Has cumplido el objetivo 3 de los últimos 4 días.');
    expect(goalMetSummary([{ goalMet: false }])).toBe('Todavía no has cumplido el objetivo estos días.');
    expect(goalMetSummary([])).toBe('');
  });
});
