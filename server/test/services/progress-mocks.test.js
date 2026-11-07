// R7 and R8 of MEJORAS: mock fields of the progress summary and the evidence in the exam report.
import { describe, expect, it } from 'vitest';
import { completeMock, makeEnv } from './mock-helpers.js';

describe('summary.mocks (R7)', () => {
  it('a complete mock has its title, overall, partial scale and grade', () => {
    const env = makeEnv();
    completeMock(env);
    const [mock] = env.services.progress.summary().mocks;
    expect(mock).toMatchObject({ examId: 'mock-1', examTitle: 'Simulacro completo 1', overall: 190, partialScale: 190, grade: 'A' });
  });

  it('a mock with Writing and Speaking pending has no overall but a partial scale', () => {
    const env = makeEnv();
    completeMock(env, { selfAssess: false });
    const [mock] = env.services.progress.summary().mocks;
    expect(mock.overall).toBeNull();
    expect(mock.grade).toBeNull();
    expect(mock.partialScale).toBe(190); // mean of Reading, Use of English and Listening
  });
});

describe('exam report (R8)', () => {
  it('lists attemptId and the evidence of a missed Part 5 question, and no evidence for the others', () => {
    const env = makeEnv();
    const session = env.services.exam.create({ examId: 'mock-1', allowPause: false }).session;
    env.services.exam.startPaper(session.id, 'rue');
    env.services.exam.saveAnswers(session.id, [
      { questionId: 'mock1-rue-p2.1', response: { text: 'at' } },
      { questionId: 'mock1-rue-p5.1', response: { choice: (env.adapters.content.getQuestion('mock1-rue-p5.1').key.answer + 1) % 4 } },
    ]);
    env.services.exam.submitPaper(session.id, 'rue');
    const { wrong } = env.services.exam.report(session.id);
    const p5 = wrong.find((w) => w.questionId === 'mock1-rue-p5.1');
    const p2 = wrong.find((w) => w.questionId === 'mock1-rue-p2.1');
    expect(p5.attemptId).toEqual(expect.any(Number));
    expect(p5.evidence).toBe(env.adapters.content.getQuestion('mock1-rue-p5.1').evidence);
    expect(p5.evidence.length).toBeGreaterThan(5);
    expect(p2.attemptId).toEqual(expect.any(Number));
    expect(p2).not.toHaveProperty('evidence');
    expect(env.adapters.attempts.getAttempt(p5.attemptId).questionId).toBe('mock1-rue-p5.1');
  });
});

