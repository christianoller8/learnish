// "Explain this mistake" (MEJORAS R10): cache key, key hash and the input Claude receives. Pure.
import { createHash } from 'node:crypto';
import { normalize } from './text.js';

const MAX_CORRECT_ANSWERS = 10;
const LETTERS = 'ABCDEFGH';

/**
 * Cache key of an answer: `choice:<n>` or `text:<normalised text>`, so two spellings the grader treats as
 * the same answer share one explanation.
 * @param {'choice'|'text'|'kwt'} format
 * @param {{ choice?: number, text?: string }|null|undefined} response
 */
export function responseKey(format, response) {
  if (format === 'choice') return `choice:${typeof response?.choice === 'number' ? response.choice : -1}`;
  return `text:${normalize(response?.text)}`;
}

/** 16 hex characters of sha256(key JSON + official explanation): when either changes, a cached explanation is stale. */
export function keyHash(question) {
  return createHash('sha256').update(JSON.stringify(question.key) + question.explanationEs).digest('hex').slice(0, 16);
}

/** Text of at most `max` characters, cut at the last end of sentence that fits (at the limit when there is none). */
export function trimToSentence(text, max) {
  const value = typeof text === 'string' ? text.trim() : '';
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const ends = [...cut.matchAll(/[.!?…](?=\s|$)/g)];
  const last = ends.at(-1);
  return last ? cut.slice(0, last.index + 1) : cut.trimEnd();
}

const labelled = (index, text) => `${LETTERS[index] ?? index + 1}) ${text}`;
const withoutVoice = (script) => script.map(({ speaker, text }) => ({ speaker, text }));

/** Public question `n` of a task (stem, options, prompt...). */
const publicQuestion = (task, n) => task.publicPayload.questions?.find((q) => q.n === n) ?? { n };

/** Paragraph that holds the gap `n` of a gapped text; the other gaps become `____`. */
function paragraphWithGap(paragraphs, n) {
  const paragraph = paragraphs.find((p) => p.includes(`{{${n}}}`)) ?? '';
  return paragraph.replace(/\{\{(\d+)\}\}/g, (all, num) => (Number(num) === n ? all : '____'));
}

/**
 * What the model sees of the question, the options it can be answered with and the context of the item.
 * @returns {{ context: object, question: object, options: string[]|null }}
 */
function describeQuestion(task, question) {
  const payload = task.publicPayload;
  const pub = publicQuestion(task, question.n);
  const item = question.context;
  if (item) {
    switch (item.kind) {
      case 'gap-choice':
        return { context: { sentence: item.sentence, options: item.options }, question: { n: question.n }, options: item.options };
      case 'gap-text':
        return { context: { sentence: item.sentence }, question: { n: question.n }, options: null };
      case 'gap-stem':
        return { context: { sentence: item.sentence, stem: item.stem }, question: { n: question.n }, options: null };
      case 'kwt':
        return { context: { sentence: item.sentence, keyword: item.keyword, before: item.before, after: item.after }, question: { n: question.n }, options: null };
      case 'listening-extract':
        return {
          context: { sentence: item.context, stem: item.stem, options: item.options, script: withoutVoice(item.script) },
          question: { n: question.n },
          options: item.options,
        };
      default:
    }
  }
  switch (task.type) {
    case 'rue.p5':
      return {
        context: { passage: payload.text.join('\n\n'), ...(question.evidence ? { evidence: question.evidence } : {}) },
        question: { n: question.n, stem: pub.stem, options: pub.options },
        options: pub.options,
      };
    case 'rue.p6':
      return {
        context: { passage: paragraphWithGap(payload.text, question.n), sentences: payload.sentences },
        question: { n: question.n },
        options: payload.sentences,
      };
    case 'rue.p7': {
      const sections = payload.sections.map((s) => s.title);
      return {
        context: question.evidence ? { evidence: question.evidence } : {},
        question: { n: question.n, stem: pub.prompt, options: sections },
        options: sections,
      };
    }
    case 'listening.p2':
      return { context: { script: withoutVoice(payload.script) }, question: { n: question.n }, options: null };
    case 'listening.p3':
      return { context: { script: withoutVoice(pub.script ?? []) }, question: { n: question.n, stem: pub.speakerLabel, options: payload.options }, options: payload.options };
    case 'listening.p4':
      return { context: { script: withoutVoice(payload.script) }, question: { n: question.n, stem: pub.stem, options: pub.options }, options: pub.options };
    default:
      return { context: {}, question: { n: question.n }, options: null };
  }
}

/**
 * Input of `ai.explainMistake`.
 * @param {{ task: import('../types.js').TaskRecord, question: import('../types.js').QuestionRecord,
 *   attempt: { response: { choice?: number, text?: string }|null, score: number, maxScore: number },
 *   grade: import('./grading.js').GradeResult }} source
 * @returns {import('../types.js').ExplainInput}
 */
export function buildExplainInput({ task, question, attempt, grade }) {
  const { context, question: shown, options } = describeQuestion(task, question);
  const picked = question.format === 'choice' ? attempt.response?.choice : undefined;
  let responseText = '';
  let correctAnswers;
  if (question.format === 'choice') {
    if (options && Number.isInteger(picked) && options[picked] !== undefined) responseText = labelled(picked, options[picked]);
    const answer = grade.correctAnswer.choice;
    correctAnswers = options?.[answer] !== undefined ? [labelled(answer, options[answer])] : [`${LETTERS[answer] ?? answer + 1}`];
  } else {
    responseText = typeof attempt.response?.text === 'string' ? attempt.response.text.trim() : '';
    correctAnswers = (grade.acceptedAnswers.length ? grade.acceptedAnswers : question.key.answers ?? []).slice(0, MAX_CORRECT_ANSWERS);
  }
  return {
    taskType: task.type,
    component: question.component,
    format: question.format,
    instructions: task.publicPayload.instructions ?? '',
    context,
    question: shown,
    responseText,
    score: attempt.score,
    maxScore: attempt.maxScore,
    reason: grade.reason ?? null,
    correctAnswers,
    explanationEs: question.explanationEs,
  };
}
