import { describe, expect, it } from 'vitest';
import { challengeView, daysLeftText, shouldShowWeekly, weeklyView } from './weekly.js';

const summary = (over = {}) => ({
  weekStart: '2026-10-26',
  weekEnd: '2026-11-01',
  studiedDays: 5,
  frozenDays: 1,
  goalMetDays: 3,
  xp: 1240,
  minutes: 130,
  tasksCompleted: 7,
  vocabReviews: 40,
  errorReviews: 12,
  firstAttempts: { count: 90, accuracy: 0.72 },
  components: [],
  stickers: 2,
  badges: [{ id: 'streak-7', name: 'Semana redonda', tier: 'silver' }],
  challenges: { completed: 2, total: 3 },
  previous: { xp: 900, minutes: 100, firstAttempts: 70, accuracy: 0.68 },
  headlineEs: 'Semana del 26 de octubre al 1 de noviembre.',
  ...over,
});

describe('shouldShowWeekly', () => {
  it('shows a finished week with at least one studied day that was not dismissed', () => {
    expect(shouldShowWeekly(summary(), null)).toBe(true);
    expect(shouldShowWeekly(summary(), '2026-10-19')).toBe(true);
  });
  it('hides it once that Monday was acknowledged', () => {
    expect(shouldShowWeekly(summary(), '2026-10-26')).toBe(false);
  });
  it('hides an empty week and missing data', () => {
    expect(shouldShowWeekly(summary({ studiedDays: 0, frozenDays: 2 }), null)).toBe(false);
    expect(shouldShowWeekly(undefined, null)).toBe(false);
  });
});

describe('weeklyView', () => {
  it('compares accuracy and XP with the week before', () => {
    const v = weeklyView(summary());
    expect(v.accuracyText).toBe('72 %');
    expect(v.accuracyDelta).toEqual({ kind: 'up', text: '+4 puntos' });
    expect(v.xpDelta).toEqual({ kind: 'up', text: '+340 XP' });
  });
  it('reports a drop and no change', () => {
    expect(weeklyView(summary({ previous: { xp: 1240, minutes: 1, firstAttempts: 10, accuracy: 0.75 } })).accuracyDelta).toEqual({ kind: 'down', text: '-3 puntos' });
    expect(weeklyView(summary({ previous: { xp: 1240, minutes: 1, firstAttempts: 10, accuracy: 0.72 } })).xpDelta).toEqual({ kind: 'flat', text: 'Igual que la anterior' });
  });
  it('has no comparison without a previous week or without answers', () => {
    expect(weeklyView(summary({ previous: null })).accuracyDelta).toBeNull();
    expect(weeklyView(summary({ previous: null })).xpDelta).toBeNull();
    const none = weeklyView(summary({ firstAttempts: { count: 0, accuracy: 0 } }));
    expect(none.accuracyText).toBe('—');
    expect(none.accuracyDelta).toBeNull();
  });
  it('lists the facts with Spanish plurals', () => {
    const v = weeklyView(summary());
    expect(v.facts.map((f) => f.text)).toEqual(['5 días de estudio', '1 día protegido', '3 días con el objetivo cumplido', '2 h 10 min', '7 tareas', '40 tarjetas de vocabulario', '12 repasos de errores']);
  });
  it('drops facts that are zero', () => {
    const v = weeklyView(summary({ frozenDays: 0, vocabReviews: 0, errorReviews: 0, goalMetDays: 0, tasksCompleted: 1 }));
    expect(v.facts.map((f) => f.text)).toEqual(['5 días de estudio', '2 h 10 min', '1 tarea']);
  });
  it('lists what was earned', () => {
    const v = weeklyView(summary());
    expect(v.earned).toEqual(['2 cromos', '1 insignia: Semana redonda', '2 de 3 retos superados']);
    expect(weeklyView(summary({ stickers: 0, badges: [], challenges: { completed: 0, total: 3 } })).earned).toEqual([]);
  });
});

describe('challengeView', () => {
  const c = (over) => ({ weekStart: '2026-11-02', slot: 1, kind: 'answers', titleEs: 'Responde 60 preguntas', descriptionEs: '', component: null, target: 60, progress: 25, xp: 60, completedAt: null, ...over });
  it('computes the ratio and the progress text', () => {
    expect(challengeView(c())).toMatchObject({ ratio: 25 / 60, done: false, progressText: '25 de 60' });
  });
  it('caps the ratio and marks a completed challenge', () => {
    expect(challengeView(c({ progress: 80, completedAt: 1 }))).toMatchObject({ ratio: 1, done: true, progressText: '60 de 60' });
  });
  it('treats progress that reached the target as done even before the server stamps it', () => {
    expect(challengeView(c({ progress: 60 })).done).toBe(true);
  });
});

describe('daysLeftText', () => {
  it('counts the days left with the right verb', () => {
    expect(daysLeftText(3)).toBe('Quedan 3 días');
    expect(daysLeftText(1)).toBe('Queda 1 día');
    expect(daysLeftText(0)).toBe('Termina hoy');
  });
});
