/**
 * Pure answer-state logic of the task player (and of the mock exam runner): the question model derived
 * from a public task, the reducer that holds drafts and grades, what "Comprobar" sends, and the live
 * key-word-transformation checker. No React and no network in here.
 */

const LETTERS = 'ABCDEFGH';

/** @param {number} index */
export const optionLetter = (index) => LETTERS[index] ?? String(index + 1);

/**
 * @typedef {{ id: string, n: number, format: 'choice'|'text'|'kwt', optionCount?: number, keyword?: string }} PlayerQuestion
 */

/**
 * The questions of a public task as the player needs them: one entry per question with its answer format.
 * @param {any} task public task (`GET /api/tasks/:id` → `task`)
 * @returns {PlayerQuestion[]}
 */
export function buildQuestions(task) {
  const questions = Array.isArray(task?.questions) ? task.questions.filter((q) => q && typeof q === 'object') : [];
  return questions.map((q) => {
    const base = { id: q.id, n: q.n };
    switch (task.type) {
      case 'rue.p2':
      case 'rue.p3':
      case 'listening.p2':
        return { ...base, format: 'text' };
      case 'rue.p4':
        return { ...base, format: 'kwt', keyword: q.keyword };
      case 'rue.p6':
        return { ...base, format: 'choice', optionCount: task.sentences?.length ?? 7 };
      case 'rue.p7':
        return { ...base, format: 'choice', optionCount: task.sections?.length ?? 5 };
      case 'listening.p3':
        return { ...base, format: 'choice', optionCount: task.options?.length ?? 8 };
      case 'drill':
        if (q.format === 'kwt') return { ...base, format: 'kwt', keyword: q.keyword };
        if (q.format === 'mcq') return { ...base, format: 'choice', optionCount: q.options?.length ?? 3 };
        return { ...base, format: 'text' };
      default:
        return { ...base, format: 'choice', optionCount: q.options?.length ?? 4 };
    }
  });
}

/** @param {any} response */
export function isAnswered(response) {
  if (!response) return false;
  if (typeof response.choice === 'number') return true;
  return typeof response.text === 'string' && response.text.trim() !== '';
}

/**
 * @typedef {{ answers: Record<string, any>, results: Record<string, any>, current: number, count: number }} AnswerState
 */

/** @param {PlayerQuestion[]} questions  @returns {AnswerState} */
export function initialAnswerState(questions) {
  return { answers: {}, results: {}, current: 0, count: questions.length };
}

/**
 * Reducer: `answer` stores a draft (ignored once the question is graded), `graded` stores the server's
 * grades (`replace` lets an accepted answer overwrite an earlier grade), `goto` moves the current question.
 * @param {AnswerState} state
 * @param {{ type: 'answer', id: string, response: any } | { type: 'graded', results: any[], replace?: boolean } | { type: 'goto', index: number } | { type: 'reset', questions: PlayerQuestion[] }} action
 * @returns {AnswerState}
 */
export function answerReducer(state, action) {
  switch (action.type) {
    case 'answer':
      if (state.results[action.id]) return state;
      return { ...state, answers: { ...state.answers, [action.id]: action.response } };
    case 'graded': {
      const results = { ...state.results };
      for (const result of action.results) {
        if (!action.replace && results[result.questionId]) continue;
        results[result.questionId] = result;
      }
      return { ...state, results };
    }
    case 'goto':
      return { ...state, current: Math.max(0, Math.min(state.count - 1, action.index)) };
    case 'reset':
      return initialAnswerState(action.questions);
    default:
      return state;
  }
}

/**
 * What "Comprobar" sends: every question without a grade. Blank written answers go as empty text (they
 * count as a miss and use the first attempt, like in the exam); choice questions only if answered.
 * @param {PlayerQuestion[]} questions
 * @param {Record<string, any>} answers
 * @param {Record<string, any>} results
 */
export function pendingToSubmit(questions, answers, results) {
  const out = [];
  for (const q of questions) {
    if (results[q.id]) continue;
    const response = answers[q.id];
    if (q.format === 'choice') {
      if (isAnswered(response)) out.push({ questionId: q.id, response: { choice: response.choice } });
    } else {
      out.push({ questionId: q.id, response: { text: response?.text ?? '' } });
    }
  }
  return out;
}

/** Written questions still blank and ungraded: the "N huecos sin responder" warning. */
export function emptyCount(questions, answers, results) {
  return questions.filter((q) => q.format !== 'choice' && !results[q.id] && !isAnswered(answers[q.id])).length;
}

/**
 * @param {any[]} results grade DTOs
 * @returns {{ score: number, max: number, correct: number, total: number, ratio: number }}
 */
export function summarize(results) {
  let score = 0;
  let max = 0;
  let correct = 0;
  for (const r of results) {
    score += r.score;
    max += r.maxScore;
    if (r.correct) correct += 1;
  }
  return { score, max, correct, total: results.length, ratio: max > 0 ? score / max : 0 };
}

/**
 * Navigator chip state.
 * @param {{ id: string }} _question
 * @param {any} answer
 * @param {any} result
 * @returns {'empty'|'answered'|'correct'|'partial'|'incorrect'}
 */
export function chipState(_question, answer, result) {
  if (result) {
    if (result.correct) return 'correct';
    return result.partial ? 'partial' : 'incorrect';
  }
  return isAnswered(answer) ? 'answered' : 'empty';
}

/**
 * Splits a text with `{{n}}` gap markers into runs: `{ text }` or `{ gap: n }`.
 * @param {string} paragraph
 * @returns {({ text: string } | { gap: number })[]}
 */
export function splitGaps(paragraph) {
  const parts = [];
  const pattern = /\{\{(\d+)\}\}/g;
  let last = 0;
  let match = pattern.exec(paragraph ?? '');
  while (match) {
    if (match.index > last) parts.push({ text: paragraph.slice(last, match.index) });
    parts.push({ gap: Number(match[1]) });
    last = match.index + match[0].length;
    match = pattern.exec(paragraph);
  }
  if (last < (paragraph ?? '').length) parts.push({ text: paragraph.slice(last) });
  return parts;
}

/**
 * The sentence of a text that holds gap `n`, split around the gap; other gaps in it become `____`.
 * @param {string[]} paragraphs
 * @param {number} n
 * @returns {{ before: string, after: string }}
 */
export function gapSentence(paragraphs, n) {
  const marker = `{{${n}}}`;
  const paragraph = (paragraphs ?? []).find((p) => p.includes(marker));
  if (!paragraph) return { before: '', after: '' };
  const sentences = paragraph.split(/(?<=[.!?]["”’')]*)\s+(?=["“‘'(]?[A-Z{])/);
  const sentence = sentences.find((s) => s.includes(marker)) ?? paragraph;
  const [before, ...rest] = sentence.split(marker);
  const blank = (text) => text.replace(/\{\{(\d+)\}\}/g, '____');
  return { before: blank(before), after: blank(rest.join(marker)) };
}

const stripPunctuation = (token) => token.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '');

/**
 * Live check of a key word transformation gap: 2 to 5 words including the key word; a contraction counts
 * as two words ("don't" = 2), like in the grader (ARCHITECTURE §6.2).
 * @param {string} text
 * @param {string} keyword
 * @returns {{ count: number, hasKeyword: boolean, state: 'empty'|'ok'|'few'|'many'|'missing', message: string }}
 */
export function kwtStatus(text, keyword) {
  const tokens = (text ?? '')
    .split(/\s+/)
    .map(stripPunctuation)
    .filter(Boolean);
  const count = tokens.reduce((sum, token) => sum + (token.includes("'") ? 2 : 1), 0);
  const hasKeyword = tokens.some((token) => token.toLowerCase() === (keyword ?? '').toLowerCase());
  const word = (n) => (n === 1 ? 'palabra' : 'palabras');
  if (count === 0) return { count, hasKeyword, state: 'empty', message: 'Entre 2 y 5 palabras, sin cambiar la palabra clave.' };
  if (count < 2 || count > 5) return { count, hasKeyword, state: count < 2 ? 'few' : 'many', message: `${count} ${word(count)}: usa entre 2 y 5` };
  if (!hasKeyword) return { count, hasKeyword, state: 'missing', message: `falta ${keyword}` };
  return { count, hasKeyword, state: 'ok', message: `${count} ${word(count)}, incluye ${keyword}` };
}
