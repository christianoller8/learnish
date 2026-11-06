import { describe, expect, it } from 'vitest';
import { acceptedAnswerKey, gradeAnswer } from '../../src/domain/grading.js';

const choice = (answer, marks = 1) => ({ format: 'choice', marks, key: { kind: 'choice', answer, optionCount: 4 }, explanationEs: 'Explicación.' });
const text = (answers, extra = {}) => ({ format: 'text', marks: 1, key: { kind: 'text', answers, singleWord: true, maxWords: null, ...extra }, explanationEs: 'Explicación.' });
const kwt = (answers, chunks = null, keyword = 'NEED') => ({ format: 'kwt', marks: 2, key: { kind: 'kwt', answers, chunks, keyword }, explanationEs: 'Explicación.' });

describe('gradeAnswer: choice', () => {
  it('gives the marks for the right option', () => {
    expect(gradeAnswer(choice(2), { choice: 2 })).toMatchObject({ score: 1, maxScore: 1, correct: true, partial: false, canAccept: false, correctAnswer: { choice: 2 }, acceptedAnswers: [], explanationEs: 'Explicación.' });
    expect(gradeAnswer(choice(1, 2), { choice: 1 })).toMatchObject({ score: 2, maxScore: 2, correct: true });
  });

  it('gives 0 for a wrong, missing or malformed answer', () => {
    expect(gradeAnswer(choice(2), { choice: 1 })).toMatchObject({ score: 0, correct: false, partial: false, canAccept: false });
    expect(gradeAnswer(choice(2), { choice: -1 }).score).toBe(0);
    expect(gradeAnswer(choice(2), {}).score).toBe(0);
    expect(gradeAnswer(choice(2), null).score).toBe(0);
    expect(gradeAnswer(choice(2), { text: '2' }).score).toBe(0);
  });
});

describe('gradeAnswer: evidence', () => {
  const withEvidence = { ...choice(1, 2), evidence: 'the old bridge' };

  it('hands back the evidence of the question, right or wrong', () => {
    expect(gradeAnswer(withEvidence, { choice: 1 })).toMatchObject({ correct: true, evidence: 'the old bridge' });
    expect(gradeAnswer(withEvidence, { choice: 0 })).toMatchObject({ correct: false, evidence: 'the old bridge' });
    expect(gradeAnswer(withEvidence, null).evidence).toBe('the old bridge');
  });

  it('adds no evidence key when the question has none', () => {
    expect(gradeAnswer(choice(1), { choice: 1 })).not.toHaveProperty('evidence');
    expect(gradeAnswer({ ...choice(1), evidence: null }, { choice: 1 })).not.toHaveProperty('evidence');
    expect(gradeAnswer({ ...choice(1), evidence: '' }, { choice: 1 })).not.toHaveProperty('evidence');
    expect(gradeAnswer(text(['to']), { text: 'to' })).not.toHaveProperty('evidence');
  });
});

describe('gradeAnswer: text', () => {
  it('accepts any variant, with the tolerant normalisation', () => {
    expect(gradeAnswer(text(['to']), { text: ' TO ' })).toMatchObject({ score: 1, correct: true, canAccept: false });
    expect(gradeAnswer(text(['cancelled']), { text: 'canceled' }).score).toBe(1);
    expect(gradeAnswer(text(['6']), { text: 'six' }).score).toBe(1);
  });

  it('gives 0 and offers "mine is valid" for a wrong answer', () => {
    const result = gradeAnswer(text(['to', 'for']), { text: 'at' });
    expect(result).toMatchObject({ score: 0, correct: false, partial: false, canAccept: true, correctAnswer: { text: 'to' }, acceptedAnswers: ['to', 'for'] });
    expect(result.reason).toBeUndefined();
  });

  it('counts a blank answer as a fail without offering to accept it', () => {
    expect(gradeAnswer(text(['to']), { text: '   ' })).toMatchObject({ score: 0, reason: 'blank', canAccept: false });
    expect(gradeAnswer(text(['to']), {})).toMatchObject({ score: 0, reason: 'blank' });
    expect(gradeAnswer(text(['to']), null)).toMatchObject({ score: 0, reason: 'blank' });
    expect(gradeAnswer(text(['to']), { text: '?!' })).toMatchObject({ score: 0, reason: 'blank' });
  });

  it('rejects answers with more words than allowed', () => {
    const q = text(['first'], { singleWord: false, maxWords: 3 });
    expect(gradeAnswer(q, { text: 'first' }).score).toBe(1);
    expect(gradeAnswer(q, { text: 'one two three four' })).toMatchObject({ score: 0, reason: 'too_many_words' });
  });

  it('accepts answers the user marked as valid', () => {
    expect(gradeAnswer(text(['to']), { text: 'towards' }, { userAccepted: ['towards'] }).score).toBe(1);
    expect(gradeAnswer(text(['to']), { text: 'at' }, { userAccepted: ['towards'] }).acceptedAnswers).toEqual(['to', 'towards']);
  });

  it('returns at most 10 accepted answers', () => {
    const many = Array.from({ length: 14 }, (_, i) => `w${i}`);
    expect(gradeAnswer(text(many), { text: 'nope' }).acceptedAnswers).toHaveLength(10);
  });
});

describe('gradeAnswer: key word transformations', () => {
  const full = ["don't need to finish", "needn't finish"];
  const chunks = [['do not need to', 'need not'], ['finish']];

  it('gives 2 points for a full answer', () => {
    expect(gradeAnswer(kwt(full, chunks), { text: "don't need to finish" })).toMatchObject({ score: 2, maxScore: 2, correct: true });
    expect(gradeAnswer(kwt(full, chunks), { text: 'do not need to finish' }).score).toBe(2);
    expect(gradeAnswer(kwt(full, chunks), { text: 'needn’t finish' }).score).toBe(2);
  });

  it('gives 1 point when one part is right', () => {
    const result = gradeAnswer(kwt(full, chunks), { text: 'need not stop' });
    expect(result).toMatchObject({ score: 1, maxScore: 2, correct: false, partial: true, canAccept: true });
    expect(gradeAnswer(kwt(full, chunks), { text: 'need to finish' }).score).toBe(1);
  });

  it('gives 0 without matching parts', () => {
    expect(gradeAnswer(kwt(full, chunks), { text: 'need banana' })).toMatchObject({ score: 0, partial: false });
  });

  it('gives no partial credit when there are no chunks', () => {
    expect(gradeAnswer(kwt(full, null), { text: 'need not stop' }).score).toBe(0);
  });

  it('fails without the key word', () => {
    expect(gradeAnswer(kwt(full, chunks), { text: 'do not have to finish' })).toMatchObject({ score: 0, reason: 'keyword_missing' });
  });

  it('fails with 1 or 6 words, contractions expanded', () => {
    expect(gradeAnswer(kwt(full, chunks), { text: 'need' })).toMatchObject({ score: 0, reason: 'word_count' });
    expect(gradeAnswer(kwt(full, chunks), { text: 'you really do not need to finish' })).toMatchObject({ score: 0, reason: 'word_count' });
    expect(gradeAnswer(kwt(full, chunks), { text: "you don't need to finish" })).toMatchObject({ reason: 'word_count' });
    expect(gradeAnswer(kwt(full, chunks), { text: "you really don't need to finish" })).toMatchObject({ reason: 'word_count' });
  });

  it('fails a blank answer', () => {
    expect(gradeAnswer(kwt(full, chunks), { text: '' })).toMatchObject({ score: 0, reason: 'blank', canAccept: false });
  });

  it('uses user accepted answers as full answers', () => {
    expect(gradeAnswer(kwt(full, chunks), { text: 'have no need to finish' }, { userAccepted: ['have no need to finish'] }).score).toBe(2);
    expect(gradeAnswer(kwt(['need not finish'], null), { text: 'need to finish' }, { userAccepted: ['need to finish'] }).score).toBe(2);
  });

  it('shows the first full answer as the correct one', () => {
    expect(gradeAnswer(kwt(full, chunks), { text: 'x' }).correctAnswer).toEqual({ text: "don't need to finish" });
  });
});

describe('acceptedAnswerKey', () => {
  it('is the normalised response', () => {
    expect(acceptedAnswerKey({ text: ' Café, TO ' })).toBe('cafe to');
    expect(acceptedAnswerKey(null)).toBe('');
  });
});
