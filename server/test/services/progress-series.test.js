// R9 of MEJORAS: components over time, answer strip and readiness.
import { describe, expect, it } from 'vitest';
import { componentOfType } from '../../src/domain/components.js';
import { allCorrect, allWrong } from './helpers.js';
import { SPEAKING_SCORES, WORDS, WRITING_SCORES, at, completeMock, makeEnv, practice } from './mock-helpers.js';

describe('ProgressService.componentSeries (R9)', () => {
  const readingTask = componentOfType('rue.p1');

  it('gives 5 weekly points for 30 days, 13 for 90 and at most 52 for all', () => {
    const env = makeEnv();
    const thirty = env.services.progress.componentSeries(30);
    expect(thirty.windowDays).toBe(30);
    expect(thirty.weeks).toEqual(['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02']);
    expect(thirty.series.map((s) => s.component)).toEqual(['reading', 'use-of-english', 'writing', 'listening', 'speaking']);
    expect(thirty.series[0].labelEs).toBe('Reading');
    expect(thirty.series.every((s) => s.points.length === 5 && s.points.every((p) => p.accuracy === null && p.count === 0))).toBe(true);
    expect(env.services.progress.componentSeries(90).weeks).toHaveLength(13);
    expect(env.services.progress.componentSeries(3650).weeks).toHaveLength(52);
    const all = env.services.progress.componentSeries();
    expect(all.windowDays).toBeNull();
    expect(all.weeks.length).toBeGreaterThanOrEqual(5);
    expect(all.weeks.length).toBeLessThanOrEqual(52);
  });

  it('weekly accuracy is score over max of the first attempts of that week; an empty week stays null', () => {
    const env = makeEnv();
    at(env, '2026-10-28');
    practice(env, 'rue-p2-001', allCorrect('rue-p2-001'));
    at(env, '2026-11-03');
    practice(env, 'rue-p1-001', allWrong('rue-p1-001'));
    at(env, '2026-11-05');
    const { series } = env.services.progress.componentSeries(30);
    const uoe = series.find((s) => s.component === 'use-of-english').points;
    expect(uoe.find((p) => p.week === '2026-10-26')).toEqual({ week: '2026-10-26', accuracy: 1, count: 8 });
    expect(uoe.find((p) => p.week === '2026-11-02')).toEqual({ week: '2026-11-02', accuracy: null, count: 0 });
    const reading = series.find((s) => s.component === readingTask).points;
    expect(reading.find((p) => p.week === '2026-11-02')).toMatchObject({ accuracy: 0, count: 8 });
  });

  it('a retry does not count, only the first attempt', () => {
    const env = makeEnv();
    practice(env, 'rue-p2-001', allWrong('rue-p2-001'));
    practice(env, 'rue-p2-001', allCorrect('rue-p2-001'));
    const point = env.services.progress.componentSeries(30).series.find((s) => s.component === 'use-of-english').points.at(-1);
    expect(point).toMatchObject({ accuracy: 0, count: 8 });
  });

  it('Writing is the mean of selfTotal over 20 and Speaking of rawTotal over 60', () => {
    const env = makeEnv();
    const { submission } = env.services.writing.createSubmission({ taskId: 'writing-p1-001' });
    const saved = env.services.writing.saveDraft(submission.id, { text: WORDS, version: submission.version }).submission;
    env.services.writing.submit(saved.id, { version: saved.version });
    env.services.writing.selfAssess(saved.id, WRITING_SCORES); // 14 / 20
    env.services.speaking.createAssessment({ taskId: 'speaking-p1-001', scores: SPEAKING_SCORES }); // 36 / 60
    const { series } = env.services.progress.componentSeries(30);
    expect(series.find((s) => s.component === 'writing').points.at(-1)).toEqual({ week: '2026-11-02', accuracy: 0.7, count: 1 });
    expect(series.find((s) => s.component === 'speaking').points.at(-1)).toEqual({ week: '2026-11-02', accuracy: 0.6, count: 1 });
  });
});

describe('ProgressService.answerStrip (R9)', () => {
  it('lists first attempts oldest first with their shape', () => {
    const env = makeEnv();
    practice(env, 'rue-p2-001', [...allCorrect('rue-p2-001').slice(0, 7), ...allWrong('rue-p2-001').slice(7)]);
    env.clock.advanceMinutes(5);
    practice(env, 'rue-p1-001', allWrong('rue-p1-001'));
    const { items } = env.services.progress.answerStrip();
    expect(items).toHaveLength(16);
    expect(items.map((i) => i.answeredAt)).toEqual([...items.map((i) => i.answeredAt)].sort((a, b) => a - b));
    expect(items[0]).toMatchObject({ questionId: 'rue-p2-001.1', taskId: 'rue-p2-001', n: 1, component: 'use-of-english', isCorrect: true, partial: false });
    expect(items[0].taskTitle).toEqual(expect.any(String));
    expect(items[7]).toMatchObject({ n: 8, isCorrect: false });
    expect(Object.keys(items[0]).sort()).toEqual(['answeredAt', 'attemptId', 'component', 'isCorrect', 'n', 'partial', 'questionId', 'taskId', 'taskTitle']);
  });

  it('filters by component, window and limit', () => {
    const env = makeEnv();
    at(env, '2026-09-01');
    practice(env, 'rue-p2-001', allCorrect('rue-p2-001'));
    at(env, '2026-11-05');
    practice(env, 'rue-p1-001', allWrong('rue-p1-001'));
    expect(env.services.progress.answerStrip({ component: 'use-of-english' }).items).toHaveLength(8);
    expect(env.services.progress.answerStrip({ days: 30 }).items.every((i) => i.taskId === 'rue-p1-001')).toBe(true);
    expect(env.services.progress.answerStrip({ limit: 3 }).items.length).toBeLessThanOrEqual(3);
    const limited = env.services.progress.answerStrip({ component: 'use-of-english', limit: 2 }).items;
    expect(limited.map((i) => i.n)).toEqual([7, 8]); // the most recent 2, oldest first
  });
});

describe('ProgressService.readiness (R9)', () => {
  it('has no estimate without data', () => {
    const env = makeEnv();
    expect(env.services.progress.readiness()).toMatchObject({ status: 'insufficient-data', estimate: null, target: 160, weakest: null });
  });

  it('uses the last mock and the profile target', () => {
    const env = makeEnv();
    completeMock(env);
    const result = env.services.progress.readiness();
    // The mock's own attempts are first attempts too, so Reading, Use of English and Listening also feed the practice estimate.
    expect(result).toMatchObject({ estimate: 190, estimateSource: 'mixed', mockEstimate: 190, practiceEstimate: 190, status: 'on-track', target: 160, gap: -30 });
    env.adapters.profile.update({ targetScale: 180 }, 0);
    expect(env.services.progress.readiness()).toMatchObject({ target: 180, status: 'on-track' });
  });

  it('mixes mock and practice and reports the weakest component of the last 30 days', () => {
    const env = makeEnv();
    completeMock(env);
    at(env, '2026-11-06');
    practice(env, 'rue-p2-001', allWrong('rue-p2-001'));
    practice(env, 'rue-p1-001', allWrong('rue-p1-001'));
    practice(env, 'listening-p1-001', env.adapters.content.listQuestions('listening-p1-001').map((q) => ({ questionId: q.id, response: { choice: (q.key.answer + 1) % 3 } })));
    const result = env.services.progress.readiness();
    expect(result.practiceEstimate).not.toBeNull();
    expect(result.estimateSource).toBe('mixed');
    expect(result.estimate).toBeLessThan(190);
    expect(result.components.length).toBeGreaterThanOrEqual(3);
    expect(['reading', 'use-of-english', 'listening']).toContain(result.weakest);
  });

  it('projects to the exam date', () => {
    const env = makeEnv();
    env.adapters.profile.update({ examDate: '2027-01-14' }, 0);
    completeMock(env);
    const result = env.services.progress.readiness();
    expect(result.daysToExam).toBe(70);
    expect(result.projectedAtExam).toBe(190);
  });
});

