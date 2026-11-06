// Projection of validated content files into the records stored in SQLite (ARCHITECTURE §5.18).
import { DECK_ORDER, TASK_INFO, TASK_TYPES, THEORY_ORDER } from './constants.js';
import { collapseSpaces, kindFromPath, scriptText } from './util.js';

const SECRET_QUESTION_KEYS = ['answer', 'answers', 'chunks', 'explanationEs', 'evidence'];
const SEARCH_TEXT_LIMIT = 600;

const byString = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function entryKind(file) {
  return file.kind ?? kindFromPath(file.path);
}

// ---------------------------------------------------------------------------
// Questions

/** Speaking part 1 and 4 have `questions` as plain strings: they are prompts, not question records. */
function hasQuestionRecords(data) {
  return Array.isArray(data.questions) && data.questions.every((q) => q !== null && typeof q === 'object');
}

function publicQuestion(taskId, question) {
  const copy = { id: `${taskId}.${question.n}`, ...question };
  for (const key of SECRET_QUESTION_KEYS) delete copy[key];
  return copy;
}

/** Sentence that holds the gap of question `n`; the other gaps become `____`. */
function sentenceWithGap(paragraphs, n) {
  const marker = `{{${n}}}`;
  const paragraph = paragraphs.find((p) => p.includes(marker)) ?? '';
  const sentences = paragraph.split(/(?<=[.!?]["”’')]*)\s+(?=["“‘'(]?[A-Z{])/);
  const sentence = sentences.find((s) => s.includes(marker)) ?? paragraph;
  return sentence.replace(/\{\{(\d+)\}\}/g, (all, num) => (Number(num) === n ? all : '____'));
}

const kwtContext = (q) => ({ kind: 'kwt', sentence: q.sentence, keyword: q.keyword, before: q.before, after: q.after });
const kwtKey = (q) => ({ kind: 'kwt', answers: q.answers, chunks: q.chunks ?? null, keyword: q.keyword });
const choiceKey = (q, optionCount) => ({ kind: 'choice', answer: q.answer, optionCount });
const textKey = (q, singleWord, maxWords) => ({ kind: 'text', answers: q.answers, singleWord, maxWords });

/** Per-question projection for each task type: format, marks, key and review context. */
const QUESTION_PROJECTION = {
  'rue.p1': (q, d) => ({ format: 'choice', marks: 1, key: choiceKey(q, q.options.length), context: { kind: 'gap-choice', sentence: sentenceWithGap(d.text, q.n), options: q.options } }),
  'rue.p2': (q, d) => ({ format: 'text', marks: 1, key: textKey(q, true, null), context: { kind: 'gap-text', sentence: sentenceWithGap(d.text, q.n) } }),
  'rue.p3': (q, d) => ({ format: 'text', marks: 1, key: textKey(q, true, null), context: { kind: 'gap-stem', sentence: sentenceWithGap(d.text, q.n), stem: q.stem } }),
  'rue.p4': (q) => ({ format: 'kwt', marks: 2, key: kwtKey(q), context: kwtContext(q) }),
  'rue.p5': (q) => ({ format: 'choice', marks: 2, key: choiceKey(q, q.options.length), context: null }),
  'rue.p6': (q, d) => ({ format: 'choice', marks: 2, key: choiceKey(q, d.sentences.length), context: null }),
  'rue.p7': (q, d) => ({ format: 'choice', marks: 1, key: choiceKey(q, d.sections.length), context: null }),
  drill(q) {
    const sentence = q.prompt?.replace('___', `{{${q.n}}}`);
    if (q.format === 'mcq') return { format: 'choice', marks: 1, key: choiceKey(q, q.options.length), context: { kind: 'gap-choice', sentence, options: q.options } };
    if (q.format === 'gap') return { format: 'text', marks: 1, key: textKey(q, true, null), context: { kind: 'gap-text', sentence } };
    if (q.format === 'wordform') return { format: 'text', marks: 1, key: textKey(q, true, null), context: { kind: 'gap-stem', sentence, stem: q.stem } };
    return { format: 'kwt', marks: 2, key: kwtKey(q), context: kwtContext(q) };
  },
  'listening.p1': (q) => ({
    format: 'choice',
    marks: 1,
    key: choiceKey(q, q.options.length),
    context: { kind: 'listening-extract', context: q.context, stem: q.stem, options: q.options, script: q.script },
  }),
  'listening.p2': (q) => ({ format: 'text', marks: 1, key: textKey(q, false, 3), context: null }),
  'listening.p3': (q, d) => ({ format: 'choice', marks: 1, key: choiceKey(q, d.options.length), context: null }),
  'listening.p4': (q) => ({ format: 'choice', marks: 1, key: choiceKey(q, q.options.length), context: null }),
};

const EVIDENCE_TYPES = ['rue.p5', 'rue.p7'];

function projectQuestions(data) {
  const project = QUESTION_PROJECTION[data.type];
  if (!project || !hasQuestionRecords(data)) return [];
  const info = TASK_INFO[data.type];
  return data.questions.map((q) => {
    const projected = project(q, data);
    return {
      id: `${data.id}.${q.n}`,
      taskId: data.id,
      n: q.n,
      component: info.component,
      format: projected.format,
      marks: projected.marks,
      key: projected.key,
      explanationEs: q.explanationEs,
      tags: q.tags ?? [],
      reviewMode: info.reviewMode,
      context: info.reviewMode === 'item' ? projected.context : null,
      // The literal quote that justifies the key (Reading Parts 5 and 7). Server side only: it is shown once the answer is graded.
      evidence: EVIDENCE_TYPES.includes(data.type) ? (q.evidence ?? null) : null,
    };
  });
}

// ---------------------------------------------------------------------------
// Tasks

function publicPayload(data) {
  const copy = structuredClone(data);
  delete copy.modelAnswer;
  if (hasQuestionRecords(data)) copy.questions = copy.questions.map((q) => publicQuestion(data.id, q));
  return copy;
}

/** Text that represents a task in the search index: never keys or explanations. */
function searchBodyText(data) {
  const publicQuestions = data.questions ?? [];
  switch (data.type) {
    case 'rue.p1': case 'rue.p2': case 'rue.p3': case 'rue.p5': case 'rue.p6':
      return data.text.join(' ');
    case 'rue.p7':
      return data.sections.map((s) => `${s.title} ${s.text.join(' ')}`).join(' ');
    case 'rue.p4':
      return publicQuestions.map((q) => q.sentence).join(' ');
    case 'drill':
      return publicQuestions.map((q) => q.prompt ?? q.sentence).join(' ');
    case 'writing.p1': case 'writing.p2':
      return [data.context, data.question].filter(Boolean).join(' ');
    case 'listening.p1':
      return publicQuestions.map((q) => scriptText(q.script)).join(' ');
    case 'listening.p3':
      return publicQuestions.map((q) => scriptText(q.script)).join(' ');
    case 'listening.p2': case 'listening.p4':
      return scriptText(data.script);
    case 'speaking.p1':
      return [data.topic, ...data.questions].join(' ');
    case 'speaking.p2':
      return [data.examinerPrompt, ...data.scenes.map((s) => s.caption), data.question].join(' ');
    case 'speaking.p3':
      return [data.centralQuestion, ...data.prompts].join(' ');
    case 'speaking.p4':
      return data.questions.join(' ');
    default:
      return '';
  }
}

function taskRecord(data, sortOrder) {
  const info = TASK_INFO[data.type];
  return {
    id: data.id,
    type: data.type,
    paper: info.paper,
    part: info.part,
    pool: data.pool,
    title: data.title,
    difficulty: data.difficulty,
    tags: data.tags,
    topicId: data.type === 'drill' ? data.topicId : null,
    publicPayload: publicPayload(data),
    privatePayload: data.modelAnswer ? { modelAnswer: data.modelAnswer } : {},
    questionIds: hasQuestionRecords(data) ? data.questions.map((q) => `${data.id}.${q.n}`) : [],
    sortOrder,
  };
}

function taskSearchDoc(data) {
  const text = collapseSpaces(searchBodyText(data).replace(/\{\{\d+\}\}/g, '___')).slice(0, SEARCH_TEXT_LIMIT);
  return {
    kind: 'task',
    refId: data.id,
    title: `${data.title} ${TASK_INFO[data.type].nameEs}`,
    body: collapseSpaces(`${data.instructions} ${text}`),
    tags: [...data.tags, data.type].join(' '),
  };
}

// ---------------------------------------------------------------------------
// Theory, vocabulary, exams

function theoryBody(data) {
  const parts = [data.summaryEs];
  for (const section of data.sections) {
    parts.push(section.heading, section.headingEs ?? '', ...section.paragraphsEs, ...(section.bullets ?? []));
    for (const example of section.examples ?? []) parts.push(example.en, example.es);
    if (section.table) parts.push(...section.table.columns, ...section.table.rows.flat());
  }
  return collapseSpaces(parts.join(' '));
}

const rank = (list, id) => {
  const index = list.indexOf(id);
  return index === -1 ? list.length : index;
};

/**
 * Turns validated content files into a ContentBundle (records of ARCHITECTURE §3.3).
 * Pure and deterministic: the result does not depend on the order of the input.
 *
 * Differences with the authoring JSON:
 * - the public payload of a task has no `answer`, `answers`, `chunks`, `explanationEs` or
 *   `evidence` in its questions, no `modelAnswer`, and every question gets an `id`;
 * - `sortOrder` of a task is its position, alphabetical by id, among the tasks of its type;
 * - mock tasks are not indexed for search.
 *
 * Review context of a question (only when `reviewMode` is `item`), by `kind`:
 * `gap-choice` {sentence, options}, `gap-text` {sentence}, `gap-stem` {sentence, stem},
 * `kwt` {sentence, keyword, before, after} and `listening-extract` {context, stem, options, script}.
 * The gap of the question is written `{{n}}` in `sentence`; other gaps are `____`.
 *
 * @param {{ path: string, kind?: string, data: any }[]} files valid content files
 * @returns {import('../types.js').ContentBundle}
 */
export function projectContent(files) {
  const tasksData = [];
  const theoryData = [];
  const deckData = [];
  const examData = [];
  for (const file of files) {
    const kind = entryKind(file);
    if (kind === 'task') tasksData.push(file.data);
    else if (kind === 'theory') theoryData.push(file.data);
    else if (kind === 'vocab') deckData.push(file.data);
    else if (kind === 'exam') examData.push(file.data);
  }

  const sortedTasks = [];
  const tasks = [];
  const questions = [];
  for (const type of TASK_TYPES) {
    const ofType = tasksData.filter((d) => d.type === type).sort((a, b) => byString(a.id, b.id));
    ofType.forEach((data, index) => {
      sortedTasks.push(data);
      tasks.push(taskRecord(data, index));
      questions.push(...projectQuestions(data));
    });
  }

  const theorySorted = [...theoryData].sort((a, b) => rank(THEORY_ORDER, a.id) - rank(THEORY_ORDER, b.id) || byString(a.id, b.id));
  const theory = theorySorted.map((data, index) => ({ id: data.id, kind: data.kind, title: data.title, payload: data, sortOrder: index }));

  const decksSorted = [...deckData].sort((a, b) => rank(DECK_ORDER, a.deck) - rank(DECK_ORDER, b.deck) || byString(a.deck, b.deck));
  const decks = decksSorted.map((data, index) => {
    const payload = { ...data };
    delete payload.cards;
    return { id: data.deck, title: data.title, payload, sortOrder: index };
  });
  const cards = decksSorted.flatMap((data) => data.cards.map((card, index) => ({ id: card.id, deck: data.deck, payload: card, sortOrder: index })));

  const exams = [...examData].sort((a, b) => byString(a.id, b.id)).map((data, index) => ({ id: data.id, title: data.title, payload: data, sortOrder: index }));

  const searchDocs = [
    ...theorySorted.map((data) => ({
      kind: 'theory',
      refId: data.id,
      title: `${data.title} ${data.titleEs}`,
      body: theoryBody(data),
      tags: data.tags.join(' '),
    })),
    ...sortedTasks.filter((d) => d.pool !== 'mock').map(taskSearchDoc),
    ...decksSorted.flatMap((deck) => deck.cards.map((card) => ({
      kind: 'vocab',
      refId: card.id,
      title: card.front,
      body: collapseSpaces(`${card.back} ${card.meaningEs} ${card.example}`),
      tags: [deck.deck, ...(card.tags ?? [])].join(' '),
    }))),
  ];

  return { tasks, questions, theory, decks, cards, exams, searchDocs };
}

/**
 * Counts of a bundle (the shape stored in `content_meta.counts_json`).
 * @param {import('../types.js').ContentBundle} bundle
 */
export function bundleCounts(bundle) {
  return {
    tasks: bundle.tasks.length,
    questions: bundle.questions.length,
    theory: bundle.theory.length,
    decks: bundle.decks.length,
    cards: bundle.cards.length,
    exams: bundle.exams.length,
  };
}
