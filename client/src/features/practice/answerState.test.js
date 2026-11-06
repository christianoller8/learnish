import { describe, expect, it } from 'vitest';
import {
  answerReducer,
  buildQuestions,
  chipState,
  emptyCount,
  gapSentence,
  initialAnswerState,
  isAnswered,
  kwtStatus,
  optionLetter,
  pendingToSubmit,
  splitGaps,
  summarize,
} from './answerState.js';

const textTask = { type: 'rue.p2', questions: [{ id: 't.1', n: 1 }, { id: 't.2', n: 2 }, { id: 't.3', n: 3 }] };

describe('optionLetter', () => {
  it('maps indexes to A-H', () => {
    expect([0, 1, 3, 7].map(optionLetter)).toEqual(['A', 'B', 'D', 'H']);
  });
});

describe('buildQuestions', () => {
  it('derives the answer format of each question from the task type', () => {
    expect(buildQuestions(textTask).map((q) => q.format)).toEqual(['text', 'text', 'text']);
    expect(buildQuestions({ type: 'rue.p1', questions: [{ id: 'a.1', n: 1, options: ['a', 'b', 'c', 'd'] }] })[0]).toMatchObject({ format: 'choice', optionCount: 4 });
    expect(buildQuestions({ type: 'rue.p4', questions: [{ id: 'a.1', n: 1, keyword: 'NEED' }] })[0]).toMatchObject({ format: 'kwt', keyword: 'NEED' });
    expect(buildQuestions({ type: 'rue.p6', sentences: new Array(7).fill('x'), questions: [{ id: 'a.1', n: 1 }] })[0]).toMatchObject({ format: 'choice', optionCount: 7 });
    expect(buildQuestions({ type: 'rue.p7', sections: new Array(5).fill({}), questions: [{ id: 'a.1', n: 1 }] })[0].optionCount).toBe(5);
    expect(buildQuestions({ type: 'listening.p3', options: new Array(8).fill('x'), questions: [{ id: 'a.1', n: 1 }] })[0].optionCount).toBe(8);
    expect(buildQuestions({ type: 'listening.p2', questions: [{ id: 'a.1', n: 1 }] })[0].format).toBe('text');
  });
  it('reads the per-item format of mini-tests', () => {
    const drill = {
      type: 'drill',
      questions: [
        { id: 'm.1', n: 1, format: 'mcq', options: ['a', 'b', 'c'] },
        { id: 'm.2', n: 2, format: 'gap' },
        { id: 'm.3', n: 3, format: 'wordform', stem: 'HAPPY' },
        { id: 'm.4', n: 4, format: 'kwt', keyword: 'WISH' },
      ],
    };
    expect(buildQuestions(drill).map((q) => q.format)).toEqual(['choice', 'text', 'text', 'kwt']);
  });
});

describe('isAnswered', () => {
  it('is true for a choice index (including 0) and non-blank text', () => {
    expect(isAnswered({ choice: 0 })).toBe(true);
    expect(isAnswered({ text: ' hi ' })).toBe(true);
    expect(isAnswered({ text: '   ' })).toBe(false);
    expect(isAnswered(undefined)).toBe(false);
  });
});

describe('answerReducer', () => {
  const questions = buildQuestions(textTask);
  it('stores drafts, grades and the current index', () => {
    let state = initialAnswerState(questions);
    state = answerReducer(state, { type: 'answer', id: 't.1', response: { text: 'to' } });
    expect(state.answers['t.1']).toEqual({ text: 'to' });
    state = answerReducer(state, { type: 'graded', results: [{ questionId: 't.1', score: 1, maxScore: 1, correct: true }] });
    expect(state.results['t.1'].correct).toBe(true);
    state = answerReducer(state, { type: 'goto', index: 2 });
    expect(state.current).toBe(2);
  });
  it('clamps goto to the question range', () => {
    const state = initialAnswerState(questions);
    expect(answerReducer(state, { type: 'goto', index: 99 }).current).toBe(2);
    expect(answerReducer(state, { type: 'goto', index: -4 }).current).toBe(0);
  });
  it('ignores edits to a question that is already graded', () => {
    let state = initialAnswerState(questions);
    state = answerReducer(state, { type: 'graded', results: [{ questionId: 't.1', score: 0, maxScore: 1, correct: false }] });
    const next = answerReducer(state, { type: 'answer', id: 't.1', response: { text: 'late' } });
    expect(next.answers['t.1']).toBeUndefined();
  });
  it('replaces a result after the user accepts an answer', () => {
    let state = initialAnswerState(questions);
    state = answerReducer(state, { type: 'graded', results: [{ questionId: 't.1', score: 0, maxScore: 1, correct: false }] });
    state = answerReducer(state, { type: 'graded', results: [{ questionId: 't.1', score: 1, maxScore: 1, correct: true }], replace: true });
    expect(state.results['t.1'].correct).toBe(true);
  });
});

describe('pendingToSubmit and emptyCount', () => {
  const questions = buildQuestions(textTask);
  it('sends every ungraded text question, blank ones as empty text', () => {
    const answers = { 't.1': { text: 'to' } };
    const results = { 't.3': { score: 1 } };
    expect(pendingToSubmit(questions, answers, results)).toEqual([
      { questionId: 't.1', response: { text: 'to' } },
      { questionId: 't.2', response: { text: '' } },
    ]);
    expect(emptyCount(questions, answers, results)).toBe(1);
  });
  it('only sends answered choice questions', () => {
    const qs = buildQuestions({ type: 'rue.p1', questions: [{ id: 'c.1', n: 1, options: ['a', 'b'] }, { id: 'c.2', n: 2, options: ['a', 'b'] }] });
    expect(pendingToSubmit(qs, { 'c.2': { choice: 0 } }, {})).toEqual([{ questionId: 'c.2', response: { choice: 0 } }]);
    expect(emptyCount(qs, {}, {})).toBe(0);
  });
});

describe('summarize', () => {
  it('adds up scores and counts full marks', () => {
    const summary = summarize([
      { score: 2, maxScore: 2, correct: true },
      { score: 1, maxScore: 2, correct: false },
      { score: 0, maxScore: 1, correct: false },
    ]);
    expect(summary).toEqual({ score: 3, max: 5, correct: 1, total: 3, ratio: 0.6 });
  });
  it('has a zero ratio without results', () => {
    expect(summarize([]).ratio).toBe(0);
  });
});

describe('chipState', () => {
  const q = { id: 'x.1', format: 'text' };
  it('prefers the grade over the draft', () => {
    expect(chipState(q, undefined, undefined)).toBe('empty');
    expect(chipState(q, { text: 'a' }, undefined)).toBe('answered');
    expect(chipState(q, { text: 'a' }, { correct: true })).toBe('correct');
    expect(chipState(q, { text: 'a' }, { correct: false, partial: true })).toBe('partial');
    expect(chipState(q, { text: 'a' }, { correct: false, partial: false })).toBe('incorrect');
  });
});

describe('splitGaps', () => {
  it('splits a paragraph into text runs and numbered gaps', () => {
    expect(splitGaps('Mia is looking forward {{1}} seeing her {{2}}.')).toEqual([
      { text: 'Mia is looking forward ' },
      { gap: 1 },
      { text: ' seeing her ' },
      { gap: 2 },
      { text: '.' },
    ]);
  });
  it('handles gaps at the edges, the example gap and plain text', () => {
    expect(splitGaps('{{0}} start')).toEqual([{ gap: 0 }, { text: ' start' }]);
    expect(splitGaps('no gaps')).toEqual([{ text: 'no gaps' }]);
    expect(splitGaps('')).toEqual([]);
  });
});

describe('gapSentence', () => {
  const text = ['The film was so good {{1}} they watched it twice. There was not {{2}} milk left.', 'Mia apologised {{3}} being late.'];
  it('returns the sentence that holds the gap, split around it, with the other gaps blanked', () => {
    expect(gapSentence(text, 1)).toEqual({ before: 'The film was so good ', after: ' they watched it twice.' });
    expect(gapSentence(text, 2)).toEqual({ before: 'There was not ', after: ' milk left.' });
    expect(gapSentence(text, 3)).toEqual({ before: 'Mia apologised ', after: ' being late.' });
  });
  it('blanks other gaps inside the same sentence', () => {
    expect(gapSentence(['A {{1}} and {{2}} end.'], 1)).toEqual({ before: 'A ', after: ' and ____ end.' });
  });
  it('is safe when the gap does not exist', () => {
    expect(gapSentence(text, 9)).toEqual({ before: '', after: '' });
  });
});

describe('kwtStatus', () => {
  it('flags an empty field', () => {
    expect(kwtStatus('', 'NEED')).toMatchObject({ state: 'empty', count: 0 });
  });
  it('accepts 2 to 5 words that include the key word', () => {
    expect(kwtStatus("don't need to", 'NEED')).toMatchObject({ state: 'ok', count: 4, message: '4 palabras, incluye NEED' });
  });
  it('counts contractions as two words', () => {
    expect(kwtStatus("didn't see", 'SEE').count).toBe(3);
  });
  it('asks for the key word when it is missing', () => {
    expect(kwtStatus('has to go', 'NEED')).toMatchObject({ state: 'missing', message: 'falta NEED' });
  });
  it('rejects fewer than 2 and more than 5 words', () => {
    expect(kwtStatus('need', 'NEED')).toMatchObject({ state: 'few', message: '1 palabra: usa entre 2 y 5' });
    expect(kwtStatus('you do not need to go there', 'NEED')).toMatchObject({ state: 'many', message: '7 palabras: usa entre 2 y 5' });
  });
  it('matches the key word ignoring case and punctuation', () => {
    expect(kwtStatus('Need, to', 'NEED').state).toBe('ok');
  });
});
