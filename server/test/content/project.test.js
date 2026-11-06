import { describe, expect, it } from 'vitest';
import { bundleCounts, projectContent } from '../../src/content-schema/project.js';
import { validateContent } from '../../src/content-schema/validate.js';
import { fixtureFiles } from './helpers.js';

const { valid } = validateContent(fixtureFiles());
const bundle = projectContent(valid);

const task = (id) => bundle.tasks.find((t) => t.id === id);
const question = (id) => bundle.questions.find((q) => q.id === id);
const search = (kind, refId) => bundle.searchDocs.find((d) => d.kind === kind && d.refId === refId);

const FORBIDDEN_IN_QUESTIONS = ['answer', 'answers', 'chunks', 'explanationEs', 'evidence'];

describe('projectContent: tasks', () => {
  it('projects every task of the fixtures', () => {
    expect(bundle.tasks).toHaveLength(37);
    expect(bundle.theory).toHaveLength(2);
    expect(bundle.decks).toHaveLength(1);
    expect(bundle.cards).toHaveLength(5);
    expect(bundle.exams).toHaveLength(1);
  });

  it('fills the task record fields', () => {
    expect(task('rue-p3-001')).toMatchObject({
      id: 'rue-p3-001',
      type: 'rue.p3',
      paper: 'rue',
      part: 3,
      pool: 'practice',
      title: 'The new library',
      difficulty: 2,
      tags: ['word-formation'],
      topicId: null,
      privatePayload: {},
    });
    expect(task('rue-p3-001').questionIds).toEqual(Array.from({ length: 8 }, (_, i) => `rue-p3-001.${i + 1}`));
  });

  it('maps papers and parts', () => {
    expect(task('listening-p2-001')).toMatchObject({ paper: 'listening', part: 2 });
    expect(task('speaking-p4-001')).toMatchObject({ paper: 'speaking', part: 4 });
    expect(task('writing-p1-001')).toMatchObject({ paper: 'writing', part: 1 });
  });

  it('puts a drill in the rue paper with a null part and its topic', () => {
    expect(task('mt-conditionals')).toMatchObject({ type: 'drill', paper: 'rue', part: null, pool: 'minitest', topicId: 'grammar-conditionals' });
  });

  it('keeps mock tasks in the mock pool', () => {
    expect(task('mock1-rue-p1').pool).toBe('mock');
  });

  it('never leaks keys or explanations in the public payload of a question', () => {
    for (const t of bundle.tasks) {
      for (const q of (t.publicPayload.questions ?? []).filter((x) => typeof x === 'object')) {
        for (const key of FORBIDDEN_IN_QUESTIONS) expect(q, `${t.id} q${q.n} ${key}`).not.toHaveProperty(key);
        expect(q.id).toBe(`${t.id}.${q.n}`);
      }
    }
  });

  it('removes the model answer from Writing and keeps it private', () => {
    const writing = task('writing-p1-001');
    expect(writing.publicPayload).not.toHaveProperty('modelAnswer');
    expect(writing.privatePayload.modelAnswer.text).toMatch(/^Many people believe/);
    expect(writing.questionIds).toEqual([]);
    expect(bundle.questions.filter((q) => q.taskId === 'writing-p1-001')).toEqual([]);
  });

  it('keeps the worked example public', () => {
    expect(task('rue-p1-001').publicPayload.example).toEqual({ options: ['visit', 'reach', 'enter', 'arrive'], answer: 3 });
  });

  it('keeps listening scripts public', () => {
    expect(task('listening-p2-001').publicPayload.script[0].text).toMatch(/Greenfield/);
  });

  it('numbers sortOrder alphabetically within each type', () => {
    const writing = bundle.tasks.filter((t) => t.type === 'writing.p2').sort((a, b) => a.sortOrder - b.sortOrder);
    expect(writing.map((t) => t.id)).toEqual(['mock1-writing-p2a', 'mock1-writing-p2b', 'mock1-writing-p2c', 'writing-p2-001']);
    expect(writing.map((t) => t.sortOrder)).toEqual([0, 1, 2, 3]);
  });
});

describe('projectContent: questions', () => {
  it('rue.p1 is a reading choice question reviewed per item', () => {
    expect(question('rue-p1-001.3')).toMatchObject({
      taskId: 'rue-p1-001',
      n: 3,
      component: 'reading',
      format: 'choice',
      marks: 1,
      key: { kind: 'choice', answer: 0, optionCount: 4 },
      reviewMode: 'item',
      tags: [],
    });
    expect(question('rue-p1-001.3').explanationEs).toMatch(/relaxed attitude/);
  });

  it('builds the review context of a gap with the other gaps hidden', () => {
    const context = question('rue-p1-001.3').context;
    expect(context.kind).toBe('gap-choice');
    expect(context.sentence).toBe('Our new manager has a very {{3}} attitude to deadlines.');
    expect(context.options).toEqual(['relaxed', 'relieved', 'released', 'related']);
  });

  it('hides the other gaps when several share a sentence', () => {
    const context = question('rue-p1-001.8').context;
    expect(context.sentence).not.toMatch(/\{\{7\}\}/);
    expect(context.sentence).toMatch(/\{\{8\}\}/);
  });

  it('rue.p2 is a single word use-of-english question', () => {
    expect(question('rue-p2-001.1')).toMatchObject({
      component: 'use-of-english',
      format: 'text',
      marks: 1,
      key: { kind: 'text', answers: ['to'], singleWord: true, maxWords: null },
      reviewMode: 'item',
    });
    expect(question('rue-p2-001.1').context).toEqual({ kind: 'gap-text', sentence: 'Mia is looking forward {{1}} seeing her cousins again.' });
  });

  it('rue.p3 keeps the stem in its context', () => {
    expect(question('rue-p3-001.6').context).toMatchObject({ kind: 'gap-stem', stem: 'EXPECT' });
  });

  it('rue.p4 is a two mark key word transformation', () => {
    expect(question('rue-p4-001.1')).toMatchObject({
      component: 'use-of-english',
      format: 'kwt',
      marks: 2,
      key: { kind: 'kwt', keyword: 'NEED', chunks: [['do not need to', 'need not'], ['finish']] },
      reviewMode: 'item',
    });
    expect(question('rue-p4-001.1').context).toEqual({
      kind: 'kwt',
      sentence: "It isn't necessary for you to finish the report today.",
      keyword: 'NEED',
      before: 'You',
      after: 'the report today.',
    });
    expect(question('rue-p4-001.2').key.chunks).toBeNull();
  });

  it('rue.p5, p6 and p7 are reading questions reviewed per task', () => {
    expect(question('rue-p5-001.2')).toMatchObject({ component: 'reading', marks: 2, reviewMode: 'task', context: null, key: { kind: 'choice', answer: 1, optionCount: 4 } });
    expect(question('rue-p6-001.1')).toMatchObject({ marks: 2, key: { kind: 'choice', answer: 0, optionCount: 7 }, reviewMode: 'task' });
    expect(question('rue-p7-001.4')).toMatchObject({ marks: 1, key: { kind: 'choice', answer: 1, optionCount: 4 }, reviewMode: 'task' });
  });

  it('keeps the evidence quote of rue.p5 and rue.p7 questions, and null for every other type', () => {
    expect(question('rue-p5-001.1').evidence).toBe('She trained as an accountant');
    expect(question('rue-p7-001.1').evidence).toEqual(expect.any(String));
    for (const q of bundle.questions) {
      const type = task(q.taskId).type;
      if (type === 'rue.p5' || type === 'rue.p7') expect(q.evidence, q.id).toEqual(expect.any(String));
      else expect(q.evidence, q.id).toBeNull();
    }
  });

  it('listening.p1 is reviewed per item with its script', () => {
    const q = question('listening-p1-001.1');
    expect(q).toMatchObject({ component: 'listening', format: 'choice', marks: 1, reviewMode: 'item', key: { kind: 'choice', answer: 1, optionCount: 3 } });
    expect(q.context.kind).toBe('listening-extract');
    expect(q.context.script[0].text).toMatch(/cooking course/);
    expect(q.context.stem).toBe('What does she say about the course?');
  });

  it('listening.p2 accepts up to three words and is reviewed per task', () => {
    expect(question('listening-p2-001.10')).toMatchObject({
      format: 'text',
      key: { kind: 'text', answers: ['membership card'], singleWord: false, maxWords: 3 },
      reviewMode: 'task',
      context: null,
    });
  });

  it('listening.p3 and p4 are choice questions reviewed per task', () => {
    expect(question('listening-p3-001.1').key).toEqual({ kind: 'choice', answer: 2, optionCount: 8 });
    expect(question('listening-p4-001.1').key).toEqual({ kind: 'choice', answer: 2, optionCount: 3 });
    expect(question('listening-p4-001.1').reviewMode).toBe('task');
  });

  it('drill questions map their format', () => {
    expect(question('mt-conditionals.1')).toMatchObject({ component: 'use-of-english', format: 'choice', marks: 1, key: { kind: 'choice', answer: 1, optionCount: 3 }, reviewMode: 'item' });
    expect(question('mt-conditionals.1').context).toEqual({ kind: 'gap-choice', sentence: 'If I {{1}} you, I would apologise.', options: ['am', 'were', 'will be'] });
    expect(question('mt-conditionals.5')).toMatchObject({ format: 'text', marks: 1, key: { kind: 'text', answers: ['rains'], singleWord: true, maxWords: null } });
    expect(question('mt-conditionals.5').context).toEqual({ kind: 'gap-text', sentence: 'Unless it {{5}} tomorrow, we will go to the beach.' });
    expect(question('mt-conditionals.7').context).toMatchObject({ kind: 'gap-stem', stem: 'CELEBRATE' });
    expect(question('mt-conditionals.8')).toMatchObject({ format: 'kwt', marks: 2, key: { kind: 'kwt', keyword: 'ENOUGH', chunks: null } });
    expect(question('mt-conditionals.8').context.kind).toBe('kwt');
  });

  it('copies the question tags and defaults to an empty list', () => {
    expect(question('rue-p1-001.1').tags).toEqual([]);
  });

  it('orders questions by task then n', () => {
    const ids = bundle.questions.filter((q) => q.taskId === 'rue-p2-001').map((q) => q.n);
    expect(ids).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('projectContent: theory, vocabulary and exams', () => {
  it('projects theory with the whole page as payload, grammar before guides', () => {
    expect(bundle.theory.map((t) => t.id)).toEqual(['grammar-conditionals', 'guide-writing']);
    expect(bundle.theory[0]).toMatchObject({ id: 'grammar-conditionals', kind: 'grammar', title: 'Conditionals', sortOrder: 0 });
    expect(bundle.theory[0].payload.miniTestTaskId).toBe('mt-conditionals');
  });

  it('projects decks and cards', () => {
    expect(bundle.decks[0]).toMatchObject({ id: 'phrasal-verbs', title: 'Phrasal verbs', sortOrder: 0 });
    expect(bundle.decks[0].payload).not.toHaveProperty('cards');
    expect(bundle.decks[0].payload.titleEs).toBe('Verbos compuestos');
    expect(bundle.cards[0]).toMatchObject({ id: 'pv-001', deck: 'phrasal-verbs', sortOrder: 0 });
    expect(bundle.cards[0].payload.front).toBe('put off');
    expect(bundle.cards[4].sortOrder).toBe(4);
  });

  it('projects exams', () => {
    expect(bundle.exams[0]).toMatchObject({ id: 'mock-1', title: 'Simulacro completo 1', sortOrder: 0 });
    expect(bundle.exams[0].payload.papers).toHaveLength(4);
  });

  it('counts the bundle', () => {
    expect(bundleCounts(bundle)).toEqual({
      tasks: 37,
      questions: bundle.questions.length,
      theory: 2,
      decks: 1,
      cards: 5,
      exams: 1,
    });
  });
});

describe('projectContent: search documents', () => {
  it('indexes theory pages in both languages', () => {
    expect(search('theory', 'grammar-conditionals')).toMatchObject({
      title: 'Conditionals Condicionales',
      tags: 'conditionals',
    });
    expect(search('theory', 'grammar-conditionals').body).toMatch(/Zero and first conditional/);
    expect(search('theory', 'grammar-conditionals').body).toMatch(/Si calientas hielo/);
  });

  it('indexes practice tasks with their Spanish type name and tags', () => {
    const doc = search('task', 'rue-p2-001');
    expect(doc.title).toBe('A day out with the cousins Parte 2 · Cloze abierto');
    expect(doc.tags).toBe('prepositions linkers rue.p2');
    expect(doc.body).toMatch(/^For questions 1–8/);
    expect(doc.body).toMatch(/Mia is looking forward/);
  });

  it('indexes mini-tests but not mock tasks', () => {
    expect(search('task', 'mt-conditionals')).toBeDefined();
    expect(bundle.searchDocs.some((d) => d.refId.startsWith('mock1-'))).toBe(false);
  });

  it('never indexes keys or explanations', () => {
    const body = search('task', 'rue-p2-001').body;
    expect(body).not.toMatch(/Look forward to/i);
    const writing = search('task', 'writing-p1-001').body;
    expect(writing).not.toMatch(/dirty air is harmful/);
  });

  it('limits the text of a task to 600 characters', () => {
    const instructions = valid.find((f) => f.id === 'listening-p2-001').data.instructions;
    expect(search('task', 'listening-p2-001').body.length).toBeLessThanOrEqual(instructions.length + 1 + 600);
  });

  it('indexes vocabulary cards', () => {
    expect(search('vocab', 'pv-001')).toEqual({
      kind: 'vocab',
      refId: 'pv-001',
      title: 'put off',
      body: 'postpone; delay aplazar We had to put off the meeting until Monday.',
      tags: 'phrasal-verbs phrasal-verbs',
    });
  });
});

describe('projectContent: determinism', () => {
  it('does not depend on the order of the input', () => {
    const reversed = projectContent([...valid].reverse());
    expect(reversed).toEqual(bundle);
  });

  it('does not mutate its input', () => {
    const before = structuredClone(valid);
    projectContent(valid);
    expect(valid).toEqual(before);
  });

  it('projects an empty set', () => {
    expect(projectContent([])).toEqual({ tasks: [], questions: [], theory: [], decks: [], cards: [], exams: [], searchDocs: [] });
  });
});
