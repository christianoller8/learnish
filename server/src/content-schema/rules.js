// Per-file content rules (ARCHITECTURE §5.17): everything that a JSON Schema cannot express
// and that needs only the file itself. Cross-file rules live in refs.js.
import { containsWordSequence, countWords, hasKeyword, kwtWordCount, normalize, variants } from '../domain/text.js';
import { AMERICAN_SPELLINGS, CONTROLLED_TAGS, DECK_CARD_PREFIX, PAPER_ORDER } from './constants.js';
import { collapseSpaces, scriptText, typeSlug } from './util.js';

/** Collects the issues of one file. */
class Collector {
  constructor() {
    /** @type {{path: string, code: string, message: string}[]} */
    this.errors = [];
    /** @type {{path: string, code: string, message: string}[]} */
    this.warnings = [];
  }

  error(path, code, message) {
    this.errors.push({ path, code, message });
  }

  warn(path, code, message) {
    this.warnings.push({ path, code, message });
  }
}

// ---------------------------------------------------------------------------
// Shared checks

function checkNumbering(out, questions) {
  questions.forEach((q, i) => {
    if (q.n !== i + 1) out.error(`/questions/${i}/n`, 'question-numbering', `question numbers must be consecutive from 1: expected ${i + 1}, found ${q.n}`);
  });
}

function checkDistinctOptions(out, path, options) {
  const seen = new Set();
  for (const option of options) {
    const key = option.trim().toLowerCase();
    if (seen.has(key)) {
      out.error(path, 'duplicate-options', `options must be different from each other ("${option}" is repeated)`);
      return;
    }
    seen.add(key);
  }
}

function checkAnswersDistinct(out, path, answers) {
  // Two answers are the same when any of their expansions ('s -> is/has, 'd -> would/had) coincide.
  const seen = new Set();
  for (const answer of answers) {
    const normalized = normalize(answer);
    if (normalized === '') {
      out.error(path, 'blank-answer', 'an accepted answer is blank after normalisation');
      continue;
    }
    const forms = variants(normalized);
    if (forms.some((form) => seen.has(form))) out.error(path, 'duplicate-answers', `accepted answers must differ after normalisation ("${answer}" repeats another variant)`);
    for (const form of forms) seen.add(form);
  }
}

function checkSingleWord(out, path, answers) {
  for (const answer of answers) {
    if (/\s/.test(answer.trim())) out.error(path, 'answer-not-single-word', `answers must be a single word: "${answer}"`);
  }
}

function checkAnswerNotStem(out, path, answers, stem) {
  const stemKey = normalize(stem);
  if (answers.some((a) => normalize(a) === stemKey)) out.error(path, 'answer-equals-stem', 'an accepted answer is identical to the given stem word');
}

function checkWordRange(out, path, words, [min, max], label) {
  if (words < min || words > max) out.warn(path, 'length-out-of-range', `${label} has ${words} words; expected ${min}-${max}`);
}

/** Gap markers `{{n}}` of a text against the questions (and the optional example). */
function checkGaps(out, data) {
  const text = data.text.join('\n');
  const counts = new Map();
  for (const match of text.matchAll(/\{\{([^{}]*)\}\}/g)) counts.set(match[1], (counts.get(match[1]) ?? 0) + 1);
  const expected = new Set(data.questions.map((q) => String(q.n)));
  for (const q of data.questions) {
    const found = counts.get(String(q.n)) ?? 0;
    if (found === 0) out.error('/text', 'gap-missing', `gap {{${q.n}}} does not appear in the text`);
    if (found > 1) out.error('/text', 'gap-duplicate', `gap {{${q.n}}} appears ${found} times; it must appear exactly once`);
  }
  for (const key of counts.keys()) {
    if (key === '0') {
      if (!data.example) out.error('/text', 'gap-example-missing', 'the text uses {{0}} but the task has no "example"');
    } else if (!expected.has(key)) {
      out.error('/text', 'gap-unknown', `the text has a gap {{${key}}} that matches no question`);
    }
  }
  if (data.example && !counts.has('0')) out.error('/text', 'gap-example-unused', 'the task has an "example" but the text has no {{0}} gap');
  if (/\{\{|\}\}/.test(text.replace(/\{\{([^{}]*)\}\}/g, ''))) out.error('/text', 'gap-malformed', 'the text has an unbalanced "{{" or "}}"');
}

function checkNoGapMarkers(out, path, text) {
  if (/\{\{|\}\}/.test(text)) out.error(path, 'gap-unexpected', 'this text must not contain {{n}} gap markers');
}

function checkEvidence(out, questions, text) {
  const haystack = collapseSpaces(text);
  questions.forEach((q, i) => {
    if (!haystack.includes(collapseSpaces(q.evidence))) out.error(`/questions/${i}/evidence`, 'evidence-not-in-text', 'evidence must be a literal quote from the text');
  });
}

function checkKwtQuestion(out, base, q) {
  checkAnswersDistinct(out, `${base}/answers`, q.answers);
  q.answers.forEach((answer, k) => {
    const words = kwtWordCount(answer);
    if (words < 2 || words > 5) out.error(`${base}/answers/${k}`, 'kwt-word-count', `the gap answer must have 2-5 words (contractions expanded); "${answer}" has ${words}`);
    if (!hasKeyword(answer, q.keyword)) out.error(`${base}/answers/${k}`, 'kwt-keyword-missing', `the answer "${answer}" must contain the key word ${q.keyword} as a word`);
    const first = normalize(answer).split(' ')[0];
    const last = normalize(answer).split(' ').pop();
    const beforeLast = normalize(q.before).split(' ').pop();
    const afterFirst = normalize(q.after).split(' ')[0];
    if ((beforeLast && first === beforeLast) || (afterFirst && last === afterFirst)) {
      out.warn(`${base}/answers/${k}`, 'kwt-edge-repeat', `the answer "${answer}" seems to repeat a word that already appears in "before" or "after"`);
    }
  });
  (q.chunks ?? []).forEach((part, p) => {
    part.forEach((variant, v) => {
      if (!q.answers.some((answer) => containsWordSequence(answer, variant))) {
        out.error(`${base}/chunks/${p}/${v}`, 'chunk-not-in-answers', `chunk "${variant}" is not a contiguous sequence of words in any full answer`);
      }
    });
  });
  if (q.answers.length === 1) out.warn(`${base}/answers`, 'kwt-single-answer', 'only one accepted variant; add the other valid ones if they exist');
}

function checkAmericanSpelling(out, data) {
  const found = new Set();
  const skip = new Set(['id', 'type', 'pool', 'tags', 'answer', 'answers', 'chunks', 'evidence', 'examFormat']);
  const walk = (value, key) => {
    if (typeof value === 'string') {
      for (const word of value.toLowerCase().match(/[a-z]+/g) ?? []) if (AMERICAN_SPELLINGS.has(word)) found.add(word);
    } else if (Array.isArray(value)) {
      for (const item of value) walk(item, key);
    } else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        if (!skip.has(k) && !k.endsWith('Es')) walk(v, k);
      }
    }
  };
  walk(data, '');
  if (found.size > 0) out.warn('', 'american-spelling', `possible American spelling (use British English): ${[...found].sort().join(', ')}`);
}

// ---------------------------------------------------------------------------
// Task id, pool and type must agree

function checkIdentity(out, data) {
  const { id, type, pool } = data;
  const mock = /^mock\d+-/.exec(id);
  if (type === 'drill') {
    if (!id.startsWith('mt-')) out.error('/id', 'id-prefix', 'a drill id must start with "mt-"');
    return;
  }
  if (id.startsWith('mt-')) out.error('/id', 'id-prefix', 'only drills may use the "mt-" prefix');
  const slug = typeSlug(type);
  if (mock) {
    if (pool !== 'mock') out.error('/pool', 'pool-mismatch', 'ids starting with "mockN-" must have pool "mock"');
    if (!id.slice(mock[0].length).startsWith(slug)) out.error('/id', 'id-prefix', `a mock task of type ${type} must be named "mockN-${slug}..."`);
  } else {
    if (pool === 'mock') out.error('/pool', 'pool-mismatch', 'pool "mock" requires an id that starts with "mockN-"');
    if (!id.startsWith(`${slug}-`)) out.error('/id', 'id-prefix', `a practice task of type ${type} must be named "${slug}-..."`);
  }
}

// ---------------------------------------------------------------------------
// Task rules by type

const TASK_RULES = {
  'rue.p1'(out, data) {
    checkNumbering(out, data.questions);
    checkGaps(out, data);
    data.questions.forEach((q, i) => checkDistinctOptions(out, `/questions/${i}/options`, q.options));
    checkWordRange(out, '/text', countWords(data.text.join(' ')), [150, 250], 'text');
  },
  'rue.p2'(out, data) {
    checkNumbering(out, data.questions);
    checkGaps(out, data);
    data.questions.forEach((q, i) => {
      checkAnswersDistinct(out, `/questions/${i}/answers`, q.answers);
      checkSingleWord(out, `/questions/${i}/answers`, q.answers);
    });
    checkWordRange(out, '/text', countWords(data.text.join(' ')), [150, 250], 'text');
  },
  'rue.p3'(out, data) {
    checkNumbering(out, data.questions);
    checkGaps(out, data);
    data.questions.forEach((q, i) => {
      checkAnswersDistinct(out, `/questions/${i}/answers`, q.answers);
      checkSingleWord(out, `/questions/${i}/answers`, q.answers);
      checkAnswerNotStem(out, `/questions/${i}/answers`, q.answers, q.stem);
    });
    checkWordRange(out, '/text', countWords(data.text.join(' ')), [150, 250], 'text');
  },
  'rue.p4'(out, data) {
    checkNumbering(out, data.questions);
    data.questions.forEach((q, i) => checkKwtQuestion(out, `/questions/${i}`, q));
  },
  'rue.p5'(out, data) {
    checkNumbering(out, data.questions);
    const text = data.text.join(' ');
    checkNoGapMarkers(out, '/text', text);
    data.questions.forEach((q, i) => checkDistinctOptions(out, `/questions/${i}/options`, q.options));
    checkEvidence(out, data.questions, text);
    checkWordRange(out, '/text', countWords(text), [550, 750], 'text');
  },
  'rue.p6'(out, data) {
    checkNumbering(out, data.questions);
    checkGaps(out, data);
    const answers = data.questions.map((q) => q.answer);
    if (new Set(answers).size !== answers.length) out.error('/questions', 'answers-not-distinct', 'each question must use a different sentence');
    checkWordRange(out, '/text', countWords(data.text.join(' ')), [500, 700], 'text');
  },
  'rue.p7'(out, data) {
    checkNumbering(out, data.questions);
    data.sections.forEach((section, i) => {
      if (section.label !== String.fromCharCode(65 + i)) out.error(`/sections/${i}/label`, 'section-labels', `section labels must run A, B, C... in order; expected ${String.fromCharCode(65 + i)}`);
    });
    const text = data.sections.map((s) => s.text.join(' ')).join(' ');
    checkNoGapMarkers(out, '/sections', text);
    data.questions.forEach((q, i) => {
      if (q.answer >= data.sections.length) out.error(`/questions/${i}/answer`, 'answer-out-of-range', `answer ${q.answer} is outside the ${data.sections.length} sections`);
    });
    const used = new Set(data.questions.map((q) => q.answer));
    data.sections.forEach((section, i) => {
      if (!used.has(i)) out.error(`/sections/${i}`, 'section-unused', `section ${section.label} is not the answer to any question`);
    });
    checkEvidence(out, data.questions, text);
    checkWordRange(out, '/sections', countWords(text), [550, 750], 'sections');
  },
  drill(out, data) {
    checkNumbering(out, data.questions);
    data.questions.forEach((q, i) => {
      const base = `/questions/${i}`;
      if (q.format === 'kwt') {
        checkKwtQuestion(out, base, q);
        return;
      }
      const gaps = q.prompt.split('___').length - 1;
      if (gaps !== 1) out.error(`${base}/prompt`, 'prompt-gap', `the prompt must contain exactly one "___" gap; it has ${gaps}`);
      if (q.format === 'mcq') {
        checkDistinctOptions(out, `${base}/options`, q.options);
        if (q.answer >= q.options.length) out.error(`${base}/answer`, 'answer-out-of-range', `answer ${q.answer} is outside the ${q.options.length} options`);
        return;
      }
      checkAnswersDistinct(out, `${base}/answers`, q.answers);
      checkSingleWord(out, `${base}/answers`, q.answers);
      if (q.format === 'wordform') checkAnswerNotStem(out, `${base}/answers`, q.answers, q.stem);
    });
  },
  'writing.p1': checkWriting,
  'writing.p2': checkWriting,
  'listening.p1'(out, data) {
    checkNumbering(out, data.questions);
    data.questions.forEach((q, i) => {
      checkDistinctOptions(out, `/questions/${i}/options`, q.options);
      checkWordRange(out, `/questions/${i}/script`, countWords(scriptText(q.script)), [80, 150], 'extract');
    });
  },
  'listening.p2'(out, data) {
    checkNumbering(out, data.questions);
    const script = scriptText(data.script);
    data.questions.forEach((q, i) => {
      const base = `/questions/${i}`;
      checkAnswersDistinct(out, `${base}/answers`, q.answers);
      q.answers.forEach((answer, k) => {
        if (countWords(answer) > 3) out.error(`${base}/answers/${k}`, 'answer-word-count', `listening answers have 1-3 words; "${answer}" has ${countWords(answer)}`);
      });
      if (!q.answers.some((answer) => containsWordSequence(script, answer))) {
        out.error(`${base}/answers`, 'answer-not-in-script', 'at least one accepted answer must appear in the script');
      }
    });
    checkWordRange(out, '/script', countWords(script), [450, 650], 'monologue');
  },
  'listening.p3'(out, data) {
    checkNumbering(out, data.questions);
    checkDistinctOptions(out, '/options', data.options);
    const answers = data.questions.map((q) => q.answer);
    if (new Set(answers).size !== answers.length) out.error('/questions', 'answers-not-distinct', 'each speaker must match a different option');
    data.questions.forEach((q, i) => checkWordRange(out, `/questions/${i}/script`, countWords(scriptText(q.script)), [90, 140], 'monologue'));
  },
  'listening.p4'(out, data) {
    checkNumbering(out, data.questions);
    data.questions.forEach((q, i) => checkDistinctOptions(out, `/questions/${i}/options`, q.options));
    checkWordRange(out, '/script', countWords(scriptText(data.script)), [550, 750], 'interview');
  },
  'speaking.p1'() {},
  'speaking.p2'(out, data) {
    data.scenes.forEach((scene, i) => checkWordRange(out, `/scenes/${i}/description`, countWords(scene.description), [30, 70], 'scene description'));
  },
  'speaking.p3'() {},
  'speaking.p4'() {},
};

function checkWriting(out, data) {
  const words = countWords(data.modelAnswer.text);
  if (words < 140 || words > 190) out.error('/modelAnswer/text', 'model-word-count', `the model answer must have 140-190 words; it has ${words}`);
}

/**
 * Rules for one task file.
 * @param {any} data a task that already passed its JSON Schema
 */
export function checkTask(data) {
  const out = new Collector();
  checkIdentity(out, data);
  TASK_RULES[data.type](out, data);
  checkAmericanSpelling(out, data);
  return out;
}

/** Rules for one theory file. */
export function checkTheory(data) {
  const out = new Collector();
  if (!data.id.startsWith(`${data.kind}-`)) out.error('/id', 'id-prefix', `a ${data.kind} page must have an id that starts with "${data.kind}-"`);
  if (data.kind === 'grammar' && !data.tags.some((tag) => CONTROLLED_TAGS.includes(tag))) {
    out.warn('/tags', 'theory-tag', 'a grammar page should carry a controlled grammar tag (ARCHITECTURE §5.15)');
  }
  checkAmericanSpelling(out, data);
  return out;
}

/** Rules for one vocabulary deck file. */
export function checkVocab(data) {
  const out = new Collector();
  const prefix = DECK_CARD_PREFIX[data.deck];
  data.cards.forEach((card, i) => {
    if (!card.id.startsWith(`${prefix}-`)) out.error(`/cards/${i}/id`, 'card-prefix', `cards of the "${data.deck}" deck must have an id that starts with "${prefix}-"`);
  });
  checkAmericanSpelling(out, data);
  return out;
}

/**
 * Task references of an exam with the type each one must have.
 * @returns {{id: string, path: string, paper: string, types: string[]}[]}
 */
export function examReferences(data) {
  const refs = [];
  for (const [index, paper] of data.papers.entries()) {
    const at = `/papers/${index}`;
    if (paper.paper === 'writing') {
      refs.push({ id: paper.part1, path: `${at}/part1`, paper: 'writing', types: ['writing.p1'] });
      paper.part2Options.forEach((id, k) => refs.push({ id, path: `${at}/part2Options/${k}`, paper: 'writing', types: ['writing.p2'] }));
    } else if (paper.paper === 'rue') {
      paper.tasks.forEach((id, k) => refs.push({ id, path: `${at}/tasks/${k}`, paper: 'rue', types: [`rue.p${k + 1}`] }));
    } else {
      paper.tasks.forEach((id, k) => refs.push({ id, path: `${at}/tasks/${k}`, paper: paper.paper, types: [`${paper.paper}.p${k + 1}`] }));
    }
  }
  return refs;
}

/** Rules for one exam composition file. */
export function checkExam(data) {
  const out = new Collector();
  const order = data.papers.map((p) => p.paper);
  if (order.join() !== PAPER_ORDER.join()) out.error('/papers', 'papers-order', `papers must come in this order: ${PAPER_ORDER.join(', ')}`);
  const seen = new Set();
  for (const ref of examReferences(data)) {
    if (seen.has(ref.id)) out.error(ref.path, 'exam-duplicate-task', `task "${ref.id}" is used twice in this exam`);
    seen.add(ref.id);
  }
  return out;
}
