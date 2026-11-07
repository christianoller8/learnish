import { describe, expect, it } from 'vitest';
import { VOLUMES } from '../../src/content-schema/constants.js';
import { validateContent } from '../../src/content-schema/validate.js';
import { canonicalHash } from '../../src/content-schema/util.js';
import { checkVolumes } from '../../src/content-schema/volumes.js';
import { codes, edited, fixture, fixtureFiles, without, withFiles } from './helpers.js';

const P1 = 'tasks/rue/rue-p1-001.json';
const P2 = 'tasks/rue/rue-p2-001.json';
const P3 = 'tasks/rue/rue-p3-001.json';
const P4 = 'tasks/rue/rue-p4-001.json';
const P5 = 'tasks/rue/rue-p5-001.json';
const P6 = 'tasks/rue/rue-p6-001.json';
const P7 = 'tasks/rue/rue-p7-001.json';
const DRILL = 'tasks/minitest/mt-conditionals.json';
const W1 = 'tasks/writing/writing-p1-001.json';
const L1 = 'tasks/listening/listening-p1-001.json';
const L2 = 'tasks/listening/listening-p2-001.json';
const L3 = 'tasks/listening/listening-p3-001.json';
const L4 = 'tasks/listening/listening-p4-001.json';
const S2 = 'tasks/speaking/speaking-p2-001.json';
const S4 = 'tasks/speaking/speaking-p4-001.json';
const MS4 = 'tasks/speaking/mock1-speaking-p4.json';
const MOCK_P1 = 'tasks/rue/mock1-rue-p1.json';
const MOCK_P2 = 'tasks/rue/mock1-rue-p2.json';
const EXAM = 'exams/mock-1.json';
const THEORY = 'theory/grammar-conditionals.json';
const GUIDE = 'theory/guide-writing.json';
const VOCAB = 'vocab/phrasal-verbs.json';

const run = (files, mode) => validateContent(files, { mode });
const errorsOf = (files, mode) => run(files, mode).errors;
const has = (files, path, code, mode) => codes(errorsOf(files, mode), path).includes(code);
const warns = (files, path, code, mode) => codes(run(files, mode).warnings, path).includes(code);

describe('validateContent: the fixtures', () => {
  it('are valid', () => {
    const result = run(fixtureFiles());
    expect(result.errors).toEqual([]);
    expect(result.valid).toHaveLength(41);
    expect(result.summary).toMatchObject({ files: 41, valid: 41, errorCount: 0, decks: 1, cards: 5, exams: 1, theory: { grammar: 1, guide: 1 } });
    expect(result.summary.byType['rue.p2']).toEqual({ practice: 1, mock: 1, minitest: 0, total: 2 });
    expect(result.summary.byType.drill).toEqual({ practice: 0, mock: 0, minitest: 1, total: 1 });
  });

  it('are valid in partial mode too', () => {
    expect(errorsOf(fixtureFiles(), 'partial')).toEqual([]);
  });

  it('accept raw text and parsed data, with Windows paths', () => {
    const files = fixtureFiles().map((f) => (f.path === P2 ? { path: P2.replaceAll('/', '\\'), text: JSON.stringify(f.data) } : f));
    const result = run(files);
    expect(result.errors).toEqual([]);
    expect(result.valid.some((f) => f.path === P2)).toBe(true);
  });

  it('describe each valid file with its kind and id', () => {
    const result = run(fixtureFiles());
    expect(result.valid.find((f) => f.path === VOCAB)).toMatchObject({ kind: 'vocab', id: 'phrasal-verbs' });
    expect(result.valid.find((f) => f.path === EXAM)).toMatchObject({ kind: 'exam', id: 'mock-1' });
    expect(result.valid.find((f) => f.path === P2)).toMatchObject({ kind: 'task', id: 'rue-p2-001' });
  });

  it('rejects an unknown mode', () => {
    expect(() => run([], 'loose')).toThrow(/Unknown validation mode/);
  });

  it('accepts an empty set', () => {
    const result = run([]);
    expect(result).toMatchObject({ valid: [], errors: [], warnings: [] });
  });
});

describe('validateContent: files', () => {
  it('reports broken JSON as an error of that file', () => {
    const files = withFiles({ path: 'tasks/rue/broken.json', text: '{ "id": ' });
    const result = run(files);
    expect(codes(result.errors, 'tasks/rue/broken.json')).toEqual(['json-parse']);
    expect(result.valid).toHaveLength(41);
  });

  it('reports files outside the known folders', () => {
    expect(has(withFiles({ path: 'misc/notes.json', data: {} }), 'misc/notes.json', 'unknown-location')).toBe(true);
  });

  it('reports a task without a valid type', () => {
    expect(has(edited(P2, (d) => { delete d.type; }), P2, 'unknown-type')).toBe(true);
    expect(has(edited(P2, (d) => { d.type = 'rue.p9'; }), P2, 'schema')).toBe(true);
  });

  it('reports the file name when it differs from the id', () => {
    expect(has(edited(P2, (d) => { d.id = 'rue-p2-009'; }), P2, 'id-filename-mismatch')).toBe(true);
    expect(has(edited(VOCAB, (d) => { d.deck = 'collocations'; }), VOCAB, 'id-filename-mismatch')).toBe(true);
  });

  it('reports a repeated id', () => {
    const copy = { path: 'tasks/rue/extra/rue-p2-001.json', data: fixture(P2) };
    const result = run(withFiles(copy));
    expect(codes(result.errors)).toContain('duplicate-id');
    expect(result.valid.filter((f) => f.id === 'rue-p2-001')).toHaveLength(1);
  });

  it('reports a repeated card id', () => {
    expect(has(edited(VOCAB, (d) => { d.cards[1].id = 'pv-001'; }), VOCAB, 'duplicate-id')).toBe(true);
  });

  it('ignores the review ledger as a content file', () => {
    const files = withFiles({ path: 'review-ledger.json', data: {} });
    expect(run(files).summary.files).toBe(41);
  });
});

describe('validateContent: JSON Schema', () => {
  it('rejects unknown properties', () => {
    const result = run(edited(P2, (d) => { d.extra = 1; }));
    expect(result.errors.find((e) => e.file === P2).message).toBe('unexpected property "extra"');
  });

  it('rejects missing required properties', () => {
    const result = run(edited(P2, (d) => { delete d.title; }));
    expect(result.errors.find((e) => e.file === P2)).toMatchObject({ code: 'schema', message: 'missing required property "title"' });
  });

  it('rejects wrong array lengths', () => {
    expect(has(edited(P1, (d) => { d.questions.pop(); }), P1, 'schema')).toBe(true);
  });

  it('rejects an invalid enum, const and pattern', () => {
    expect(has(edited(P2, (d) => { d.pool = 'archive'; }), P2, 'schema')).toBe(true);
    expect(has(edited(P2, (d) => { d.examFormat = 'fce-2030'; }), P2, 'schema')).toBe(true);
    expect(has(edited(P2, (d) => { d.id = 'Bad_ID'; }), P2, 'schema')).toBe(true);
    expect(has(edited(P4, (d) => { d.questions[0].keyword = 'need'; }), P4, 'schema')).toBe(true);
  });

  it('rejects short explanations', () => {
    expect(has(edited(P2, (d) => { d.questions[0].explanationEs = 'Corto'; }), P2, 'schema')).toBe(true);
  });

  it('rejects an unknown drill format', () => {
    expect(has(edited(DRILL, (d) => { d.questions[0].format = 'weird'; }), DRILL, 'schema')).toBe(true);
  });

  it('requires a mini-test in grammar pages and none in guides', () => {
    expect(has(edited(THEORY, (d) => { d.miniTestTaskId = null; }), THEORY, 'schema')).toBe(true);
    expect(has(edited(GUIDE, (d) => { d.miniTestTaskId = 'mt-x'; }), GUIDE, 'schema')).toBe(true);
    expect(has(edited(THEORY, (d) => { d.commonMistakes.pop(); }), THEORY, 'schema')).toBe(true);
  });

  it('rejects an exam with the wrong number of papers or tasks', () => {
    expect(has(edited(EXAM, (d) => { d.papers.pop(); }), EXAM, 'schema')).toBe(true);
    expect(has(edited(EXAM, (d) => { d.papers[0].tasks.pop(); }), EXAM, 'schema')).toBe(true);
  });

  it('rejects a repeated scene keyword and an unknown one', () => {
    expect(has(edited(S2, (d) => { d.scenes[0].keywords = ['family', 'family']; }), S2, 'schema')).toBe(true);
    expect(has(edited(S2, (d) => { d.scenes[0].keywords = ['family', 'spaceship']; }), S2, 'schema')).toBe(true);
  });

  it('requires a 140-190 word range constant', () => {
    expect(has(edited(W1, (d) => { d.wordRange = [100, 150]; }), W1, 'schema')).toBe(true);
  });
});

describe('validateContent: ids, pools and prefixes', () => {
  it('requires the mt- prefix on drills and forbids it elsewhere', () => {
    const drill = { path: 'tasks/minitest/drill-x.json', data: { ...fixture(DRILL), id: 'drill-x' } };
    expect(has(withFiles(drill), drill.path, 'id-prefix')).toBe(true);
    const other = { path: 'tasks/rue/mt-extra.json', data: { ...fixture(P2), id: 'mt-extra' } };
    expect(has(withFiles(other), other.path, 'id-prefix')).toBe(true);
  });

  it('keeps pool and id prefix coherent', () => {
    expect(has(edited(MOCK_P2, (d) => { d.pool = 'practice'; }), MOCK_P2, 'pool-mismatch')).toBe(true);
    expect(has(edited(P2, (d) => { d.pool = 'mock'; }), P2, 'pool-mismatch')).toBe(true);
  });

  it('keeps the id prefix coherent with the type', () => {
    const practice = { path: 'tasks/rue/listening-p9-001.json', data: { ...fixture(P2), id: 'listening-p9-001' } };
    expect(has(withFiles(practice), practice.path, 'id-prefix')).toBe(true);
    const mock = { path: 'tasks/rue/mock1-rue-p9.json', data: { ...fixture(MOCK_P2), id: 'mock1-rue-p9' } };
    expect(has(withFiles(mock), mock.path, 'id-prefix')).toBe(true);
  });

  it('keeps theory and card prefixes coherent', () => {
    const page = { path: 'theory/guide-conditionals.json', data: { ...fixture(THEORY), id: 'guide-conditionals' } };
    expect(has(withFiles(page), page.path, 'id-prefix')).toBe(true);
    expect(has(edited(VOCAB, (d) => { d.cards[0].id = 'col-001'; }), VOCAB, 'card-prefix')).toBe(true);
  });
});

describe('validateContent: questions', () => {
  it('requires consecutive numbering', () => {
    expect(has(edited(P2, (d) => { d.questions[2].n = 5; }), P2, 'question-numbering')).toBe(true);
  });

  it('requires different options', () => {
    expect(has(edited(P1, (d) => { d.questions[0].options[1] = d.questions[0].options[0].toUpperCase(); }), P1, 'duplicate-options')).toBe(true);
    expect(has(edited(L4, (d) => { d.questions[0].options[1] = d.questions[0].options[0]; }), L4, 'duplicate-options')).toBe(true);
    expect(has(edited(L3, (d) => { d.options[1] = d.options[0]; }), L3, 'duplicate-options')).toBe(true);
  });

  it('checks the accepted answers after normalisation', () => {
    expect(has(edited(P2, (d) => { d.questions[0].answers = ['to', 'TO']; }), P2, 'duplicate-answers')).toBe(true);
    expect(has(edited(P2, (d) => { d.questions[0].answers = ['colour', 'color']; }), P2, 'duplicate-answers')).toBe(true);
    expect(has(edited(P2, (d) => { d.questions[0].answers = ['?']; }), P2, 'blank-answer')).toBe(true);
  });

  it('requires single word answers in open cloze and word formation', () => {
    expect(has(edited(P2, (d) => { d.questions[0].answers = ['in order']; }), P2, 'answer-not-single-word')).toBe(true);
    expect(has(edited(P3, (d) => { d.questions[0].answers = ['the construction']; }), P3, 'answer-not-single-word')).toBe(true);
  });

  it('does not accept the stem as the answer of word formation', () => {
    expect(has(edited(P3, (d) => { d.questions[5].answers = ['expect']; }), P3, 'answer-equals-stem')).toBe(true);
  });
});

describe('validateContent: gaps', () => {
  it('requires every gap in the text', () => {
    expect(has(edited(P1, (d) => { d.text[0] = d.text[0].replace('{{2}}', 'x'); }), P1, 'gap-missing')).toBe(true);
  });

  it('forbids a repeated gap', () => {
    expect(has(edited(P1, (d) => { d.text[1] += ' {{3}}'; }), P1, 'gap-duplicate')).toBe(true);
  });

  it('forbids gaps without a question', () => {
    expect(has(edited(P1, (d) => { d.text[1] += ' {{9}}'; }), P1, 'gap-unknown')).toBe(true);
    expect(has(edited(P1, (d) => { d.text[1] += ' {{a}}'; }), P1, 'gap-unknown')).toBe(true);
  });

  it('links {{0}} and the example', () => {
    expect(has(edited(P1, (d) => { delete d.example; }), P1, 'gap-example-missing')).toBe(true);
    expect(has(edited(P1, (d) => { d.text[0] = d.text[0].replace('{{0}}', 'x'); }), P1, 'gap-example-unused')).toBe(true);
  });

  it('forbids unbalanced braces', () => {
    expect(has(edited(P1, (d) => { d.text[1] += ' {{4'; }), P1, 'gap-malformed')).toBe(true);
  });

  it('forbids gap markers where there are none', () => {
    expect(has(edited(P5, (d) => { d.text[0] += ' {{1}}'; }), P5, 'gap-unexpected')).toBe(true);
    expect(has(edited(P7, (d) => { d.sections[0].text[0] += ' {{1}}'; }), P7, 'gap-unexpected')).toBe(true);
  });
});

describe('validateContent: key word transformations', () => {
  const edit = (fn) => edited(P4, (d) => fn(d.questions[0]));

  it('requires 2 to 5 words', () => {
    expect(has(edit((q) => { q.answers = ['need']; }), P4, 'kwt-word-count')).toBe(true);
    expect(has(edit((q) => { q.answers = ['do not need to even finish']; }), P4, 'kwt-word-count')).toBe(true);
  });

  it('counts a contraction as two words', () => {
    expect(has(edit((q) => { q.answers = ["you really don't need to finish"]; }), P4, 'kwt-word-count')).toBe(true);
    expect(has(edit((q) => { q.answers = ["don't need to finish"]; }), P4, 'kwt-word-count')).toBe(false);
  });

  it('requires the key word', () => {
    expect(has(edit((q) => { q.answers = ['do not have to finish']; }), P4, 'kwt-keyword-missing')).toBe(true);
  });

  it('requires every chunk to come from a full answer', () => {
    expect(has(edit((q) => { q.chunks = [['banana'], ['finish']]; }), P4, 'chunk-not-in-answers')).toBe(true);
  });

  it('warns about a single accepted variant and repeated edge words', () => {
    expect(warns(edit((q) => { q.answers = ["needn't finish"]; q.chunks = undefined; }), P4, 'kwt-single-answer')).toBe(true);
    expect(warns(edit((q) => { q.answers = ["you needn't finish"]; q.chunks = undefined; }), P4, 'kwt-edge-repeat')).toBe(true);
    expect(warns(edit((q) => { q.answers = ['need not finish']; q.chunks = undefined; q.after = 'finish'; }), P4, 'kwt-edge-repeat')).toBe(true);
  });

  it('applies the same rules to drills', () => {
    expect(has(edited(DRILL, (d) => { d.questions[7].answers = ['had']; }), DRILL, 'kwt-word-count')).toBe(true);
  });
});

describe('validateContent: reading rules', () => {
  it('requires evidence to be a quote of the text', () => {
    expect(has(edited(P5, (d) => { d.questions[0].evidence = 'not in the text'; }), P5, 'evidence-not-in-text')).toBe(true);
    expect(has(edited(P7, (d) => { d.questions[0].evidence = 'not in the sections'; }), P7, 'evidence-not-in-text')).toBe(true);
  });

  it('ignores line breaks and spacing when matching evidence', () => {
    expect(has(edited(P5, (d) => { d.questions[0].evidence = 'She  trained\nas an accountant'; }), P5, 'evidence-not-in-text')).toBe(false);
  });

  it('requires different sentences in gapped text', () => {
    expect(has(edited(P6, (d) => { d.questions[1].answer = 0; }), P6, 'answers-not-distinct')).toBe(true);
  });

  it('checks the sections of multiple matching', () => {
    expect(has(edited(P7, (d) => { d.sections[1].label = 'C'; }), P7, 'section-labels')).toBe(true);
    expect(has(edited(P7, (d) => { d.questions[0].answer = 5; }), P7, 'answer-out-of-range')).toBe(true);
    expect(has(edited(P7, (d) => { d.questions.forEach((q) => { q.answer = Math.min(q.answer, 2); }); }), P7, 'section-unused')).toBe(true);
  });
});

describe('validateContent: drills', () => {
  it('requires exactly one gap in the prompt', () => {
    expect(has(edited(DRILL, (d) => { d.questions[0].prompt = 'If I were you.'; }), DRILL, 'prompt-gap')).toBe(true);
    expect(has(edited(DRILL, (d) => { d.questions[4].prompt = 'It ___ and ___.'; }), DRILL, 'prompt-gap')).toBe(true);
  });

  it('checks choice, gap and word formation questions', () => {
    expect(has(edited(DRILL, (d) => { d.questions[0].answer = 3; }), DRILL, 'answer-out-of-range')).toBe(true);
    expect(has(edited(DRILL, (d) => { d.questions[0].options[1] = 'am'; }), DRILL, 'duplicate-options')).toBe(true);
    expect(has(edited(DRILL, (d) => { d.questions[4].answers = ['it rains']; }), DRILL, 'answer-not-single-word')).toBe(true);
    expect(has(edited(DRILL, (d) => { d.questions[6].answers = ['celebrate']; }), DRILL, 'answer-equals-stem')).toBe(true);
  });
});

describe('validateContent: writing, listening and speaking', () => {
  it('requires a 140-190 word model answer', () => {
    expect(has(edited(W1, (d) => { d.modelAnswer.text = 'Far too short to be a model.'; }), W1, 'model-word-count')).toBe(true);
  });

  it('checks the gaps of the listening monologue', () => {
    expect(has(edited(L2, (d) => { d.questions[0].answers = ['one two three four']; }), L2, 'answer-word-count')).toBe(true);
    expect(has(edited(L2, (d) => { d.questions[0].answers = ['Smith']; }), L2, 'answer-not-in-script')).toBe(true);
    expect(has(edited(L2, (d) => { d.questions[1].answers = ['seven', 'SEVEN']; }), L2, 'duplicate-answers')).toBe(true);
  });

  it('accepts a number written in words in the script for a digit answer', () => {
    expect(has(edited(L2, (d) => { d.questions[1].answers = ['7']; }), L2, 'answer-not-in-script')).toBe(false);
  });

  it('requires different answers for the speakers of part 3', () => {
    expect(has(edited(L3, (d) => { d.questions[1].answer = d.questions[0].answer; }), L3, 'answers-not-distinct')).toBe(true);
  });

  it('numbers listening questions', () => {
    expect(has(edited(L1, (d) => { d.questions[1].n = 7; }), L1, 'question-numbering')).toBe(true);
  });
});

describe('validateContent: warnings', () => {
  it('warns about texts outside the expected length', () => {
    expect(warns(fixtureFiles(), P1, 'length-out-of-range')).toBe(true);
    expect(warns(fixtureFiles(), L2, 'length-out-of-range')).toBe(true);
    expect(warns(fixtureFiles(), 'tasks/speaking/speaking-p2-001.json', 'length-out-of-range')).toBe(false);
  });

  it('warns about frequent American spellings in English text only', () => {
    expect(warns(edited(P5, (d) => { d.text[0] = d.text[0].replace('neighbours', 'neighbors'); }), P5, 'american-spelling')).toBe(true);
    expect(warns(edited(P5, (d) => { d.questions[0].explanationEs = 'El color de la respuesta es azul y claro.'; }), P5, 'american-spelling')).toBe(false);
    expect(warns(edited(VOCAB, (d) => { d.cards[0].example = 'The color is red.'; }), VOCAB, 'american-spelling')).toBe(true);
    expect(warns(edited(THEORY, (d) => { d.title = 'Color conditionals'; }), THEORY, 'american-spelling')).toBe(true);
  });

  it('warns when a grammar page has no controlled tag', () => {
    expect(warns(edited(THEORY, (d) => { d.tags = ['miscellaneous']; }), THEORY, 'theory-tag')).toBe(true);
  });
});

describe('validateContent: exams', () => {
  it('requires the order rue, writing, listening, speaking', () => {
    expect(has(edited(EXAM, (d) => { d.papers.reverse(); }), EXAM, 'papers-order')).toBe(true);
  });

  it('forbids using a task twice', () => {
    expect(has(edited(EXAM, (d) => { d.papers[0].tasks[1] = d.papers[0].tasks[0]; }), EXAM, 'exam-duplicate-task')).toBe(true);
  });
});

describe('validateContent: references', () => {
  it('reports a missing task as an error and drops the exam', () => {
    const files = without(MOCK_P1);
    const result = run(files);
    expect(codes(result.errors, EXAM)).toEqual(['missing-reference']);
    expect(result.valid.some((f) => f.path === EXAM)).toBe(false);
    expect(result.valid.some((f) => f.path === MOCK_P2)).toBe(true);
  });

  it('reports a missing task as a warning in partial mode and keeps the exam', () => {
    const result = run(without(MOCK_P1), 'partial');
    expect(result.errors).toEqual([]);
    expect(codes(result.warnings, EXAM)).toContain('missing-reference');
    expect(result.valid.some((f) => f.path === EXAM)).toBe(true);
  });

  it('treats a task discarded for errors as missing', () => {
    const files = edited(MOCK_P2, (d) => { d.questions[0].answers = ['to', 'TO']; });
    const result = run(files);
    expect(codes(result.errors, MOCK_P2)).toContain('duplicate-answers');
    expect(codes(result.errors, EXAM)).toContain('missing-reference');
    expect(result.valid.some((f) => f.path === EXAM)).toBe(false);
  });

  it('requires the exam to name tasks of the right type and pool', () => {
    expect(has(edited(EXAM, (d) => { [d.papers[0].tasks[0], d.papers[0].tasks[1]] = [d.papers[0].tasks[1], d.papers[0].tasks[0]]; }), EXAM, 'exam-task-type')).toBe(true);
    expect(has(edited(EXAM, (d) => { d.papers[0].tasks[0] = 'rue-p1-001'; }), EXAM, 'exam-task-pool')).toBe(true);
  });

  it('requires a mock task to belong to exactly one exam', () => {
    const second = { path: 'exams/mock-2.json', data: { ...fixture(EXAM), id: 'mock-2' } };
    const result = run(withFiles(second));
    expect(codes(result.errors, 'exams/mock-2.json')).toContain('mock-task-multiple-exams');
    expect(result.valid.some((f) => f.path === EXAM)).toBe(true);
  });

  it('reports mock tasks that no exam uses', () => {
    const files = without(EXAM);
    expect(codes(errorsOf(files), MOCK_P1)).toEqual(['mock-task-unreferenced']);
    const partial = run(files, 'partial');
    expect(partial.errors).toEqual([]);
    expect(codes(partial.warnings, MOCK_P1)).toContain('mock-task-unreferenced');
    expect(partial.valid.some((f) => f.path === MOCK_P1)).toBe(true);
  });

  it('does not drop the mock tasks of an exam that fails for another reason', () => {
    const result = run(edited(EXAM, (d) => { d.papers.reverse(); }));
    expect(codes(result.errors, EXAM)).toEqual(['papers-order']);
    expect(result.valid.some((f) => f.path === MOCK_P1)).toBe(true);
  });

  it('checks the related task of speaking part 4', () => {
    expect(has(edited(S4, (d) => { d.relatedTaskId = 'speaking-p2-001'; }), S4, 'related-task-type')).toBe(true);
    expect(has(edited(S4, (d) => { d.relatedTaskId = 'mock1-speaking-p3'; }), S4, 'related-task-pool')).toBe(true);
    expect(has(edited(S4, (d) => { d.relatedTaskId = 'speaking-p3-999'; }), S4, 'missing-reference')).toBe(true);
    expect(warns(edited(MS4, (d) => { d.relatedTaskId = 'mock1-speaking-p9'; }), MS4, 'missing-reference', 'partial')).toBe(true);
  });

  it('links a drill and its grammar page in both directions', () => {
    const noTheory = run(without(THEORY));
    expect(codes(noTheory.errors, DRILL)).toEqual(['missing-reference']);

    const wrongMini = run(edited(THEORY, (d) => { d.miniTestTaskId = 'mt-other'; }));
    expect(codes(wrongMini.errors, THEORY)).toContain('missing-reference');
    expect(codes(wrongMini.errors, DRILL)).toContain('drill-topic-mismatch');

    const guideTopic = run(edited(DRILL, (d) => { d.topicId = 'guide-writing'; }));
    expect(codes(guideTopic.errors, DRILL)).toContain('drill-topic-mismatch');

    const other = { path: 'theory/grammar-other.json', data: { ...fixture(THEORY), id: 'grammar-other', miniTestTaskId: 'mt-conditionals' } };
    expect(codes(run(withFiles(other)).errors, other.path)).toContain('minitest-topic');
  });

  it('turns missing theory references into warnings in partial mode', () => {
    const result = run(without(DRILL), 'partial');
    expect(result.errors).toEqual([]);
    expect(codes(result.warnings, THEORY)).toContain('missing-reference');
  });
});

describe('validateContent: strict mode', () => {
  it('requires the volumes of the catalogue', () => {
    const result = run(fixtureFiles(), 'strict');
    expect(result.errors.length).toBeGreaterThan(10);
    expect(result.errors.every((e) => e.code === 'volume' && e.file === '')).toBe(true);
    expect(result.errors.map((e) => e.message)).toContain('practice rue.p1: 1 of 8 required');
    expect(result.errors.map((e) => e.message)).toContain('cards in deck phrasal-verbs: 5 of 40 required');
  });

  it('finds no shortfall in a full catalogue', () => {
    const entries = [];
    const task = (type, pool, extra = {}) => entries.push({ kind: 'task', id: `${type}-${entries.length}`, data: { type, pool, ...extra } });
    for (const [type, n] of Object.entries(VOLUMES.practice)) {
      for (let i = 0; i < n; i += 1) task(type, 'practice', type === 'writing.p2' ? { genre: ['article', 'email', 'letter', 'report', 'review'][i % 5] } : {});
    }
    for (const [genre, n] of Object.entries(VOLUMES.writingP2Genres)) {
      for (let i = 0; i < n; i += 1) task('writing.p2', 'practice', { genre });
    }
    for (let i = 0; i < VOLUMES.minitest; i += 1) task('drill', 'minitest');
    for (const [type, n] of Object.entries(VOLUMES.mock)) for (let i = 0; i < n; i += 1) task(type, 'mock');
    for (let i = 0; i < VOLUMES.grammar; i += 1) entries.push({ kind: 'theory', data: { kind: 'grammar' } });
    for (let i = 0; i < VOLUMES.guides; i += 1) entries.push({ kind: 'theory', data: { kind: 'guide' } });
    for (let i = 0; i < VOLUMES.decks; i += 1) entries.push({ kind: 'vocab', data: { deck: `deck-${i}`, cards: new Array(VOLUMES.cardsPerDeck).fill({}) } });
    for (let i = 0; i < VOLUMES.exams; i += 1) entries.push({ kind: 'exam', data: {} });
    expect(checkVolumes(entries)).toEqual([]);
  });
});

describe('validateContent: review ledger', () => {
  const ledger = (record) => ({ path: 'review-ledger.json', data: { 'rue-p2-001': record } });
  const good = () => ({ sha256: canonicalHash(fixture(P2)), verdict: 'ok', reviewedAt: '2026-11-05' });
  const reviewWarnings = (files) => run(files).warnings.filter((w) => w.code.startsWith('review-') || w.code === 'ledger-invalid');

  it('is silent when the file did not change', () => {
    expect(reviewWarnings(withFiles(ledger(good())))).toEqual([]);
  });

  it('warns when a file changed after its review', () => {
    const [warning] = reviewWarnings(withFiles(ledger({ ...good(), sha256: 'a'.repeat(64) })));
    expect(warning).toMatchObject({ file: P2, code: 'review-stale' });
  });

  it('warns when the reviewer asked for fixes', () => {
    expect(codes(reviewWarnings(withFiles(ledger({ ...good(), verdict: 'fix' }))))).toEqual(['review-fix']);
  });

  it('warns about a ledger that is not valid', () => {
    expect(codes(reviewWarnings(withFiles({ path: 'review-ledger.json', text: '{ nope' })))).toEqual(['ledger-invalid']);
    expect(codes(reviewWarnings(withFiles(ledger({ ...good(), verdict: 'maybe' }))))).toEqual(['ledger-invalid']);
    expect(run(withFiles(ledger({ ...good(), verdict: 'maybe' }))).errors).toEqual([]);
  });
});
