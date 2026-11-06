// Constants shared by the content validator and the projection (ARCHITECTURE §5).

/** @type {import('../types.js').TaskType[]} */
export const TASK_TYPES = [
  'rue.p1', 'rue.p2', 'rue.p3', 'rue.p4', 'rue.p5', 'rue.p6', 'rue.p7',
  'writing.p1', 'writing.p2',
  'listening.p1', 'listening.p2', 'listening.p3', 'listening.p4',
  'speaking.p1', 'speaking.p2', 'speaking.p3', 'speaking.p4',
  'drill',
];

/**
 * Component, marks, format and review mode per task type (§5.1). For `drill` the format and
 * marks are decided per question (`drill` entry holds the common part only).
 * @type {Record<string, {paper: string, part: number|null, component: string, format: string|null, marks: number|null, reviewMode: string|null, nameEs: string}>}
 */
export const TASK_INFO = {
  'rue.p1': { paper: 'rue', part: 1, component: 'reading', format: 'choice', marks: 1, reviewMode: 'item', nameEs: 'Parte 1 · Cloze de opción múltiple' },
  'rue.p2': { paper: 'rue', part: 2, component: 'use-of-english', format: 'text', marks: 1, reviewMode: 'item', nameEs: 'Parte 2 · Cloze abierto' },
  'rue.p3': { paper: 'rue', part: 3, component: 'use-of-english', format: 'text', marks: 1, reviewMode: 'item', nameEs: 'Parte 3 · Formación de palabras' },
  'rue.p4': { paper: 'rue', part: 4, component: 'use-of-english', format: 'kwt', marks: 2, reviewMode: 'item', nameEs: 'Parte 4 · Transformaciones con palabra clave' },
  'rue.p5': { paper: 'rue', part: 5, component: 'reading', format: 'choice', marks: 2, reviewMode: 'task', nameEs: 'Parte 5 · Opción múltiple de texto largo' },
  'rue.p6': { paper: 'rue', part: 6, component: 'reading', format: 'choice', marks: 2, reviewMode: 'task', nameEs: 'Parte 6 · Frases eliminadas' },
  'rue.p7': { paper: 'rue', part: 7, component: 'reading', format: 'choice', marks: 1, reviewMode: 'task', nameEs: 'Parte 7 · Emparejamiento múltiple' },
  drill: { paper: 'rue', part: null, component: 'use-of-english', format: null, marks: null, reviewMode: 'item', nameEs: 'Mini-test de gramática' },
  'writing.p1': { paper: 'writing', part: 1, component: 'writing', format: null, marks: null, reviewMode: null, nameEs: 'Writing parte 1 · Ensayo' },
  'writing.p2': { paper: 'writing', part: 2, component: 'writing', format: null, marks: null, reviewMode: null, nameEs: 'Writing parte 2 · Artículo, correo, carta, informe o reseña' },
  'listening.p1': { paper: 'listening', part: 1, component: 'listening', format: 'choice', marks: 1, reviewMode: 'item', nameEs: 'Listening parte 1 · Extractos breves' },
  'listening.p2': { paper: 'listening', part: 2, component: 'listening', format: 'text', marks: 1, reviewMode: 'task', nameEs: 'Listening parte 2 · Completar frases' },
  'listening.p3': { paper: 'listening', part: 3, component: 'listening', format: 'choice', marks: 1, reviewMode: 'task', nameEs: 'Listening parte 3 · Emparejar hablantes' },
  'listening.p4': { paper: 'listening', part: 4, component: 'listening', format: 'choice', marks: 1, reviewMode: 'task', nameEs: 'Listening parte 4 · Entrevista' },
  'speaking.p1': { paper: 'speaking', part: 1, component: 'speaking', format: null, marks: null, reviewMode: null, nameEs: 'Speaking parte 1 · Entrevista' },
  'speaking.p2': { paper: 'speaking', part: 2, component: 'speaking', format: null, marks: null, reviewMode: null, nameEs: 'Speaking parte 2 · Describir y comparar' },
  'speaking.p3': { paper: 'speaking', part: 3, component: 'speaking', format: null, marks: null, reviewMode: null, nameEs: 'Speaking parte 3 · Tarea colaborativa' },
  'speaking.p4': { paper: 'speaking', part: 4, component: 'speaking', format: null, marks: null, reviewMode: null, nameEs: 'Speaking parte 4 · Discusión' },
};

/** Order of the papers inside a mock exam. */
export const PAPER_ORDER = ['rue', 'writing', 'listening', 'speaking'];

/** Top-level folder of `content/` -> kind of file. */
export const KIND_BY_FOLDER = { tasks: 'task', theory: 'theory', vocab: 'vocab', exams: 'exam' };

export const LEDGER_PATH = 'review-ledger.json';

export const DECK_ORDER = ['collocations', 'phrasal-verbs', 'word-formation'];
export const DECK_CARD_PREFIX = { collocations: 'col', 'phrasal-verbs': 'pv', 'word-formation': 'wf' };

/** Display order of the theory pages (curriculum order); unknown ids go last, alphabetically. */
export const THEORY_ORDER = [
  'grammar-present-perfect', 'grammar-narrative-tenses', 'grammar-future-forms', 'grammar-conditionals',
  'grammar-wishes-regrets', 'grammar-passive-causative', 'grammar-reported-speech', 'grammar-relative-clauses',
  'grammar-modals-deduction', 'grammar-modals-obligation', 'grammar-verb-patterns', 'grammar-used-to-would',
  'grammar-comparison', 'grammar-linkers',
  'guide-reading-use-of-english', 'guide-writing', 'guide-listening', 'guide-speaking',
];

/** Controlled grammar and lexical tags (§5.15). */
export const CONTROLLED_TAGS = [
  'present-perfect', 'narrative-tenses', 'future-forms', 'conditionals', 'wishes', 'passive', 'causative',
  'reported-speech', 'relative-clauses', 'modals-deduction', 'modals-obligation', 'verb-patterns', 'used-to',
  'comparison', 'linkers', 'articles', 'prepositions', 'pronouns', 'quantifiers', 'auxiliaries', 'inversion',
  'phrasal-verbs', 'collocations', 'idioms', 'fixed-phrases', 'word-formation',
];

/** Short list of frequent American spellings; they only produce warnings. */
export const AMERICAN_SPELLINGS = new Set([
  'color', 'colors', 'colored', 'colorful', 'favorite', 'favorites', 'center', 'centers', 'centered',
  'theater', 'theaters', 'traveled', 'traveling', 'traveler', 'travelers', 'organize', 'organized',
  'organizing', 'organization', 'realize', 'realized', 'apologize', 'apologized', 'recognize',
  'recognized', 'neighbor', 'neighbors', 'neighborhood', 'behavior', 'honor', 'humor', 'flavor',
  'labor', 'analyze', 'analyzed', 'defense', 'gray', 'canceled', 'canceling', 'fulfill', 'mom',
  'aluminum', 'catalog', 'dialog', 'pajamas', 'airplane', 'jewelry', 'skeptical', 'sulfur', 'criticize',
  'summarize', 'memorize', 'specialize', 'emphasize', 'minimize', 'maximize',
]);

/** Minimum volumes required by `--strict` (§5.16). */
export const VOLUMES = {
  practice: {
    'rue.p1': 3, 'rue.p2': 3, 'rue.p3': 3, 'rue.p4': 4, 'rue.p5': 3, 'rue.p6': 3, 'rue.p7': 2,
    'writing.p1': 6, 'writing.p2': 14,
    'listening.p1': 3, 'listening.p2': 2, 'listening.p3': 4, 'listening.p4': 3,
    'speaking.p1': 4, 'speaking.p2': 8, 'speaking.p3': 6, 'speaking.p4': 6,
  },
  minitest: 14,
  mock: {
    'rue.p1': 2, 'rue.p2': 2, 'rue.p3': 2, 'rue.p4': 2, 'rue.p5': 2, 'rue.p6': 2, 'rue.p7': 2,
    'writing.p1': 2, 'writing.p2': 6,
    'listening.p1': 2, 'listening.p2': 2, 'listening.p3': 2, 'listening.p4': 2,
    'speaking.p1': 2, 'speaking.p2': 2, 'speaking.p3': 2, 'speaking.p4': 2,
  },
  writingP2Genres: { article: 4, email: 2, letter: 2, report: 3, review: 3 },
  exams: 2,
  grammar: 14,
  guides: 4,
  decks: 3,
  cardsPerDeck: 40,
};
