// Grading of one answer (ARCHITECTURE §6.2). Pure.
import { containsWordSequence, hasKeyword, isTextMatch, kwtWordCount, normalize } from './text.js';

const MAX_ACCEPTED_SHOWN = 10;

/**
 * @typedef {{ score: number, maxScore: number, correct: boolean, partial: boolean,
 *   reason?: 'blank'|'too_many_words'|'keyword_missing'|'word_count',
 *   correctAnswer: {choice: number}|{text: string}, acceptedAnswers: string[],
 *   explanationEs: string, canAccept: boolean, evidence?: string }} GradeResult  `evidence`: literal quote that justifies the key, only when the question has one
 */

/** Key under which "mine is valid" stores a typed response. */
export function acceptedAnswerKey(response) {
  return normalize(response?.text);
}

function result(question, score, extra = {}) {
  const maxScore = question.marks;
  return {
    score,
    maxScore,
    correct: score === maxScore,
    partial: score > 0 && score < maxScore,
    correctAnswer: { choice: 0 },
    acceptedAnswers: [],
    explanationEs: question.explanationEs,
    canAccept: false,
    ...extra,
  };
}

function gradeChoice(question, response) {
  const picked = response && typeof response.choice === 'number' ? response.choice : null;
  const score = picked === question.key.answer ? question.marks : 0;
  return result(question, score, { correctAnswer: { choice: question.key.answer } });
}

function typedResult(question, score, accepted, reason) {
  const all = [...question.key.answers, ...accepted];
  return result(question, score, {
    ...(reason ? { reason } : {}),
    correctAnswer: { text: question.key.answers[0] },
    acceptedAnswers: all.slice(0, MAX_ACCEPTED_SHOWN),
    canAccept: score < question.marks && reason !== 'blank',
  });
}

function gradeText(question, response, accepted) {
  const typed = typeof response?.text === 'string' ? response.text : '';
  if (normalize(typed) === '') return typedResult(question, 0, accepted, 'blank');
  const { maxWords, answers } = question.key;
  if (maxWords && kwtWordCount(typed) > maxWords) return typedResult(question, 0, accepted, 'too_many_words');
  return typedResult(question, isTextMatch(typed, [...answers, ...accepted]) ? question.marks : 0, accepted);
}

function gradeKwt(question, response, accepted) {
  const typed = typeof response?.text === 'string' ? response.text : '';
  const { answers, chunks, keyword } = question.key;
  if (normalize(typed) === '') return typedResult(question, 0, accepted, 'blank');
  if (!hasKeyword(typed, keyword)) return typedResult(question, 0, accepted, 'keyword_missing');
  const words = kwtWordCount(typed);
  if (words < 2 || words > 5) return typedResult(question, 0, accepted, 'word_count');
  if (isTextMatch(typed, [...answers, ...accepted])) return typedResult(question, question.marks, accepted);
  const partial = (chunks ?? []).some((part) => part.some((variant) => containsWordSequence(typed, variant)));
  return typedResult(question, partial ? 1 : 0, accepted);
}

/**
 * Grades a response against a question record.
 * @param {{ format: 'choice'|'text'|'kwt', marks: 1|2, key: object, explanationEs: string }} question
 * @param {unknown} response  `{choice}` or `{text}`; anything else grades as blank / wrong
 * @param {{ userAccepted?: string[] }} [options]  answers the user marked as valid before
 * @returns {GradeResult}
 */
export function gradeAnswer(question, response, { userAccepted = [] } = {}) {
  let graded;
  if (question.format === 'choice') graded = gradeChoice(question, response);
  else if (question.format === 'text') graded = gradeText(question, response, userAccepted);
  else graded = gradeKwt(question, response, userAccepted);
  return typeof question.evidence === 'string' && question.evidence !== '' ? { ...graded, evidence: question.evidence } : graded;
}
