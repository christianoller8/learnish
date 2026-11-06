import { describe, expect, it } from 'vitest';
import { accuracy, blankResponse, criterionAccuracy, isFirstAttempt, isSessionComplete, pendingQuestionIds, summarizeAttempts } from '../../src/domain/attempt-rules.js';

describe('first attempt rule', () => {
  it('a question is a first attempt only when it never had an attempt', () => {
    expect(isFirstAttempt(false)).toBe(true);
    expect(isFirstAttempt(true)).toBe(false);
  });
});

describe('summarizeAttempts', () => {
  it('adds scores and counts the answered questions', () => {
    expect(summarizeAttempts([{ score: 1, maxScore: 1 }, { score: 0, maxScore: 1 }, { score: 1, maxScore: 2 }])).toEqual({ score: 2, maxScore: 4, answeredCount: 3 });
    expect(summarizeAttempts([])).toEqual({ score: 0, maxScore: 0, answeredCount: 0 });
  });
});

describe('isSessionComplete', () => {
  it('requires every question to be answered', () => {
    expect(isSessionComplete(8, 8)).toBe(true);
    expect(isSessionComplete(7, 8)).toBe(false);
    expect(isSessionComplete(0, 0)).toBe(false);
  });
});

describe('pendingQuestionIds', () => {
  it('lists the questions of the task not answered yet, in order', () => {
    expect(pendingQuestionIds(['t.1', 't.2', 't.3'], ['t.2'])).toEqual(['t.1', 't.3']);
    expect(pendingQuestionIds(['t.1'], ['t.1'])).toEqual([]);
  });
});

describe('blankResponse', () => {
  it('has the shape of the question format', () => {
    expect(blankResponse('choice')).toEqual({ choice: -1 });
    expect(blankResponse('text')).toEqual({ text: '' });
    expect(blankResponse('kwt')).toEqual({ text: '' });
  });
});

describe('accuracy', () => {
  it('is score over max, 0 without data', () => {
    expect(accuracy(3, 4)).toBe(0.75);
    expect(accuracy(0, 0)).toBe(0);
  });
});

describe('criterionAccuracy', () => {
  it('averages totals over the maximum (writing /20, speaking /60)', () => {
    expect(criterionAccuracy([10, 20], 20)).toBe(0.75);
    expect(criterionAccuracy([30], 60)).toBe(0.5);
    expect(criterionAccuracy([], 20)).toBe(0);
  });
});
