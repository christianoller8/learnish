import { describe, expect, it } from 'vitest';
import { planLegacyImport, sanitizeLegacyState } from '../../src/domain/legacy-import.js';

const TODAY = '2026-11-05';
const noProfile = { examDate: null };

describe('sanitizeLegacyState', () => {
  it('keeps the valid fields', () => {
    const { state, ignored } = sanitizeLegacyState({
      examDate: '2027-02-10', streak: 4, lastStudyDate: '2026-11-04',
      history: [{ date: '2026-11-01', correct: 3, total: 5 }], writingText: 'hello',
    });
    expect(state).toEqual({ examDate: '2027-02-10', streak: 4, lastStudyDate: '2026-11-04', history: [{ date: '2026-11-01', correct: 3, total: 5 }], writingText: 'hello' });
    expect(ignored).toEqual([]);
  });

  it('never throws and drops corrupt fields', () => {
    const { state, ignored } = sanitizeLegacyState({
      examDate: '2027-13-40', streak: '3', lastStudyDate: 20261104, history: 'nope', writingText: { a: 1 }, stats: { reading: null }, todayTasks: 'x',
    });
    expect(state).toEqual({});
    expect(ignored).toEqual(expect.arrayContaining(['examDate', 'streak', 'lastStudyDate', 'history', 'writingText', 'stats', 'todayTasks']));
  });

  it.each([null, undefined, 'text', 42, [], true])('accepts %s without throwing', (raw) => {
    expect(sanitizeLegacyState(raw).state).toEqual({});
  });

  it('limits the streak to an integer between 0 and 3650', () => {
    expect(sanitizeLegacyState({ streak: 3651 }).state).toEqual({});
    expect(sanitizeLegacyState({ streak: -1 }).state).toEqual({});
    expect(sanitizeLegacyState({ streak: 2.5 }).state).toEqual({});
    expect(sanitizeLegacyState({ streak: 0 }).state).toEqual({ streak: 0 });
  });

  it('keeps only valid history entries, up to 400', () => {
    const history = [
      { date: '2026-11-01', correct: 1, total: 2 }, { date: 'bad', correct: 1, total: 2 }, null, { date: '2026-11-02', correct: 'x', total: 2 },
      { date: '2026-11-03', correct: 3, total: 2 }, { date: '2026-11-04', correct: 2, total: 2 },
    ];
    expect(sanitizeLegacyState({ history }).state.history.map((h) => h.date)).toEqual(['2026-11-01', '2026-11-04']);
    const many = Array.from({ length: 450 }, () => ({ date: '2026-01-01', correct: 1, total: 1 }));
    expect(sanitizeLegacyState({ history: many }).state.history).toHaveLength(400);
  });

  it('limits the writing text to 10000 characters', () => {
    expect(sanitizeLegacyState({ writingText: 'a'.repeat(10001) }).state).toEqual({});
    expect(sanitizeLegacyState({ writingText: 'a'.repeat(10000) }).state.writingText).toHaveLength(10000);
  });
});

describe('planLegacyImport', () => {
  it('imports the exam date only when the profile has none', () => {
    expect(planLegacyImport({ examDate: '2027-02-10' }, { today: TODAY, profile: noProfile })).toMatchObject({ examDate: '2027-02-10', summary: { examDateImported: true } });
    expect(planLegacyImport({ examDate: '2027-02-10' }, { today: TODAY, profile: { examDate: '2027-03-01' } })).toMatchObject({ examDate: null, summary: { examDateImported: false } });
  });

  it('turns history dates up to today into legacy study days', () => {
    const plan = planLegacyImport({ history: [{ date: '2026-11-03' }, { date: '2026-11-03' }, { date: '2026-11-05' }, { date: '2026-11-06' }, { date: '2026-10-01' }] }, { today: TODAY, profile: noProfile });
    expect(plan.studyDays).toEqual(['2026-10-01', '2026-11-03', '2026-11-05']);
    expect(plan.summary.studyDaysImported).toBe(3);
  });

  it('turns the old streak into consecutive days ending on lastStudyDate', () => {
    const plan = planLegacyImport({ streak: 3, lastStudyDate: '2026-11-04' }, { today: TODAY, profile: noProfile });
    expect(plan.studyDays).toEqual(['2026-11-02', '2026-11-03', '2026-11-04']);
  });

  it('caps the streak at 365 days and ignores a future last study day or an empty streak', () => {
    expect(planLegacyImport({ streak: 900, lastStudyDate: TODAY }, { today: TODAY, profile: noProfile }).studyDays).toHaveLength(365);
    expect(planLegacyImport({ streak: 3, lastStudyDate: '2026-11-09' }, { today: TODAY, profile: noProfile }).studyDays).toEqual([]);
    expect(planLegacyImport({ streak: 0, lastStudyDate: TODAY }, { today: TODAY, profile: noProfile }).studyDays).toEqual([]);
    expect(planLegacyImport({ streak: 3 }, { today: TODAY, profile: noProfile }).studyDays).toEqual([]);
  });

  it('merges history and streak days without duplicates', () => {
    const plan = planLegacyImport({ streak: 2, lastStudyDate: '2026-11-04', history: [{ date: '2026-11-04' }, { date: '2026-10-20' }] }, { today: TODAY, profile: noProfile });
    expect(plan.studyDays).toEqual(['2026-10-20', '2026-11-03', '2026-11-04']);
  });

  it('grants 10 XP per day, at most 1000', () => {
    expect(planLegacyImport({ streak: 5, lastStudyDate: TODAY }, { today: TODAY, profile: noProfile }).summary.xpGranted).toBe(50);
    const history = Array.from({ length: 150 }, (_, i) => ({ date: `2026-0${1 + Math.floor(i / 28)}-${String((i % 28) + 1).padStart(2, '0')}` }));
    expect(planLegacyImport({ history }, { today: TODAY, profile: noProfile }).summary.xpGranted).toBe(1000);
  });

  it('reports nothing to import for an empty state', () => {
    const plan = planLegacyImport({}, { today: TODAY, profile: noProfile });
    expect(plan.nothingToImport).toBe(true);
    expect(plan.summary).toMatchObject({ examDateImported: false, studyDaysImported: 0, xpGranted: 0 });
    expect(plan.summary.notesEs).toBeInstanceOf(Array);
  });

  it('explains that the old statistics are not imported', () => {
    const plan = planLegacyImport({ streak: 1, lastStudyDate: TODAY }, { today: TODAY, profile: noProfile });
    expect(plan.nothingToImport).toBe(false);
    expect(plan.summary.notesEs.join(' ')).toMatch(/estadísticas/);
  });
});
