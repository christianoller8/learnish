import { describe, expect, it } from 'vitest';
import { bundleCounts } from '../../src/content-schema/index.js';
import { contractSuite, emptyBundle, fixtureBundle } from './support.js';

const META = { hash: 'abc123', loadedAt: 1_700_000_000_123 };

const task = (id, over = {}) => ({
  id,
  type: 'rue.p2',
  paper: 'rue',
  part: 2,
  pool: 'practice',
  title: `Task ${id}`,
  difficulty: 2,
  tags: ['linkers'],
  topicId: null,
  publicPayload: { id, text: ['x'] },
  privatePayload: {},
  questionIds: [],
  sortOrder: 0,
  ...over,
});

/** Contract of ContentRepository (adapters.content). */
export function runContentContract(label, makeAdapters) {
  contractSuite(`ContentRepository contract: ${label}`, makeAdapters, (use) => {
    it('exposes the fixture projection exactly as projected', () => {
      const { content } = use().adapters;
      const bundle = fixtureBundle();
      const meta = content.getMeta();
      expect(meta.counts).toEqual(bundleCounts(bundle));
      expect(typeof meta.hash).toBe('string');
      for (const expected of bundle.tasks) {
        // questionIds are derived from the stored questions (speaking tasks have none).
        const questionIds = bundle.questions.filter((q) => q.taskId === expected.id).map((q) => q.id);
        expect(content.getTask(expected.id)).toEqual({ ...expected, questionIds });
      }
      for (const expected of bundle.questions) expect(content.getQuestion(expected.id)).toEqual({ ...expected, evidence: expected.evidence ?? null });
      for (const expected of bundle.theory) expect(content.getTheory(expected.id)).toEqual(expected);
      for (const expected of bundle.exams) expect(content.getExam(expected.id)).toEqual(expected);
    });

    it('returns null for unknown ids', () => {
      const { content } = use().adapters;
      expect(content.getTask('nope')).toBeNull();
      expect(content.getQuestion('nope.1')).toBeNull();
      expect(content.getTheory('nope')).toBeNull();
      expect(content.getVocabCard('nope')).toBeNull();
      expect(content.getExam('nope')).toBeNull();
    });

    it('reports the meta and zero counts for an empty bundle', () => {
      const { content } = use().adapters;
      content.replaceAll(emptyBundle(), META);
      expect(content.getMeta()).toEqual({ ...META, counts: { tasks: 0, questions: 0, theory: 0, decks: 0, cards: 0, exams: 0 } });
    });

    it('lists tasks in sortOrder, filtered by type, paper, pool and topic', () => {
      const { content } = use().adapters;
      const bundle = fixtureBundle();
      const all = content.listTasks();
      expect(all.map((t) => t.id).sort()).toEqual(bundle.tasks.map((t) => t.id).sort());
      for (let i = 1; i < all.length; i += 1) expect(all[i].sortOrder).toBeGreaterThanOrEqual(all[i - 1].sortOrder);
      const p1 = content.listTasks({ type: 'rue.p1' });
      expect(p1.length).toBeGreaterThan(0);
      expect(p1.every((t) => t.type === 'rue.p1')).toBe(true);
      expect(content.listTasks({ paper: 'listening' }).every((t) => t.paper === 'listening')).toBe(true);
      expect(content.listTasks({ pool: 'mock' }).every((t) => t.pool === 'mock')).toBe(true);
      expect(content.listTasks({ pool: 'minitest', topicId: 'grammar-conditionals' }).map((t) => t.id)).toEqual(['mt-conditionals']);
      expect(content.listTasks({ type: 'rue.p1', pool: 'mock' }).map((t) => t.id)).toEqual(['mock1-rue-p1']);
      expect(content.listTasks({ topicId: 'nothing' })).toEqual([]);
    });

    it('orders tasks by sortOrder regardless of insertion order', () => {
      const { content } = use().adapters;
      const bundle = emptyBundle();
      bundle.tasks = [task('c', { sortOrder: 2 }), task('a', { sortOrder: 0 }), task('b', { sortOrder: 1 })];
      content.replaceAll(bundle, META);
      expect(content.listTasks({ type: 'rue.p2' }).map((t) => t.id)).toEqual(['a', 'b', 'c']);
    });

    it('lists the questions of a task ordered by n', () => {
      const { content } = use().adapters;
      const bundle = fixtureBundle();
      const questions = content.listQuestions('rue-p1-001');
      expect(questions.map((q) => q.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(questions).toEqual(bundle.questions.filter((q) => q.taskId === 'rue-p1-001').map((q) => ({ ...q, evidence: q.evidence ?? null })));
      expect(content.getTask('rue-p1-001').questionIds).toEqual(questions.map((q) => q.id));
      expect(content.listQuestions('nope')).toEqual([]);
    });

    it('keeps a null question context and structured keys intact', () => {
      const { content } = use().adapters;
      expect(content.getQuestion('rue-p5-001.1').context).toBeNull();
      expect(content.getQuestion('rue-p4-001.1').key.kind).toBe('kwt');
      expect(content.getQuestion('rue-p2-001.1').key).toMatchObject({ kind: 'text', singleWord: true });
    });

    it('lists theory, decks, vocabulary cards and exams in sortOrder', () => {
      const { content } = use().adapters;
      const bundle = emptyBundle();
      bundle.theory = [
        { id: 't2', kind: 'guide', title: 'Two', payload: { n: 2 }, sortOrder: 1 },
        { id: 't1', kind: 'grammar', title: 'One', payload: { n: 1 }, sortOrder: 0 },
      ];
      bundle.decks = [
        { id: 'collocations', title: 'Collocations', payload: { a: 1 }, sortOrder: 0 },
        { id: 'phrasal-verbs', title: 'Phrasal verbs', payload: { a: 2 }, sortOrder: 1 },
      ];
      bundle.cards = [
        { id: 'pv-2', deck: 'phrasal-verbs', payload: { front: 'b' }, sortOrder: 1 },
        { id: 'pv-1', deck: 'phrasal-verbs', payload: { front: 'a' }, sortOrder: 0 },
        { id: 'col-1', deck: 'collocations', payload: { front: 'c' }, sortOrder: 0 },
      ];
      bundle.exams = [
        { id: 'e2', title: 'Two', payload: { x: 2 }, sortOrder: 1 },
        { id: 'e1', title: 'One', payload: { x: 1 }, sortOrder: 0 },
      ];
      content.replaceAll(bundle, META);
      expect(content.listTheory().map((t) => t.id)).toEqual(['t1', 't2']);
      expect(content.getTheory('t2')).toEqual(bundle.theory[0]);
      expect(content.listDecks().map((d) => d.id)).toEqual(['collocations', 'phrasal-verbs']);
      expect(content.listVocabCards('phrasal-verbs').map((c) => c.id)).toEqual(['pv-1', 'pv-2']);
      expect(content.listVocabCards().map((c) => c.id).sort()).toEqual(['col-1', 'pv-1', 'pv-2']);
      expect(content.listVocabCards('nope')).toEqual([]);
      expect(content.getVocabCard('pv-2')).toEqual(bundle.cards[0]);
      expect(content.listExams().map((e) => e.id)).toEqual(['e1', 'e2']);
      expect(content.getExam('e1')).toEqual(bundle.exams[1]);
    });

    it('replaces everything on replaceAll, including meta and the search index', () => {
      const { content } = use().adapters;
      const bundle = emptyBundle();
      bundle.tasks = [task('only', { tags: ['zebra'] })];
      bundle.searchDocs = [{ kind: 'task', refId: 'only', title: 'Only task', body: 'quokka habitat', tags: 'zebra' }];
      content.replaceAll(bundle, META);
      expect(content.listTasks().map((t) => t.id)).toEqual(['only']);
      expect(content.getTheory('grammar-conditionals')).toBeNull();
      expect(content.getMeta()).toEqual({ ...META, counts: { tasks: 1, questions: 0, theory: 0, decks: 0, cards: 0, exams: 0 } });
      expect(content.search('conditionals', { limit: 5 })).toEqual([]);
      expect(content.search('quokka', { limit: 5 }).map((h) => h.refId)).toEqual(['only']);
    });

    it('is idempotent: loading the same bundle twice leaves one copy', () => {
      const { content } = use().adapters;
      const before = content.listTasks().length;
      content.replaceAll(fixtureBundle(), META);
      content.replaceAll(fixtureBundle(), META);
      expect(content.listTasks()).toHaveLength(before);
      expect(content.search('conditionals', { limit: 50 }).filter((h) => h.refId === 'grammar-conditionals')).toHaveLength(1);
    });

    it('keeps the previous content when a replaceAll fails half way', () => {
      const { content } = use().adapters;
      const before = content.listTasks().length;
      const broken = emptyBundle();
      broken.tasks = [task('dup'), task('dup')];
      expect(() => content.replaceAll(broken, META)).toThrow();
      expect(content.listTasks()).toHaveLength(before);
      expect(content.getMeta().hash).not.toBe(META.hash);
    });

    describe('evidence', () => {
      const questionWith = (evidence) => ({
        id: 'ev.1', taskId: 'ev', n: 1, component: 'reading', format: 'choice', marks: 2, key: { kind: 'choice', answer: 1, optionCount: 4 },
        explanationEs: 'Porque lo dice el texto.', tags: [], reviewMode: 'task', context: null, ...(evidence === undefined ? {} : { evidence }),
      });

      it('stores the evidence quote and returns it from both reads', () => {
        const { content } = use().adapters;
        const bundle = emptyBundle();
        bundle.tasks = [task('ev', { type: 'rue.p5', part: 5, questionIds: ['ev.1'] })];
        bundle.questions = [questionWith('the old bridge')];
        content.replaceAll(bundle, META);
        expect(content.getQuestion('ev.1').evidence).toBe('the old bridge');
        expect(content.listQuestions('ev')[0].evidence).toBe('the old bridge');
      });

      it('returns null when the question has no evidence', () => {
        const { content } = use().adapters;
        const bundle = emptyBundle();
        bundle.tasks = [task('ev', { questionIds: ['ev.1'] })];
        bundle.questions = [questionWith(undefined)];
        content.replaceAll(bundle, META);
        expect(content.getQuestion('ev.1').evidence).toBeNull();
        bundle.questions = [questionWith(null)];
        content.replaceAll(bundle, META);
        expect(content.getQuestion('ev.1').evidence).toBeNull();
      });
    });

    describe('search terms', () => {
      const withDocs = (content, docs) => {
        const bundle = emptyBundle();
        bundle.searchDocs = docs.map((d, i) => ({ kind: 'task', refId: `d${i}`, tags: '', ...d }));
        content.replaceAll(bundle, META);
      };

      it('lists every indexed word once with the number of documents holding it', () => {
        const { content } = use().adapters;
        withDocs(content, [
          { title: 'Only task', body: 'quokka habitat quokka', tags: 'zebra' },
          { title: 'Another task', body: 'habitat of the zebra', tags: '' },
        ]);
        expect(content.listSearchTerms()).toEqual([
          { term: 'another', docs: 1 },
          { term: 'habitat', docs: 2 },
          { term: 'of', docs: 1 },
          { term: 'only', docs: 1 },
          { term: 'quokka', docs: 1 },
          { term: 'task', docs: 2 },
          { term: 'the', docs: 1 },
          { term: 'zebra', docs: 2 },
        ]);
      });

      it('folds case and accents like the index does', () => {
        const { content } = use().adapters;
        withDocs(content, [{ title: 'Condición', body: 'CONDICIÓN y Condicional', tags: '' }]);
        expect(content.listSearchTerms()).toEqual([
          { term: 'condicion', docs: 1 },
          { term: 'condicional', docs: 1 },
          { term: 'y', docs: 1 },
        ]);
      });

      it('is empty without documents and follows replaceAll', () => {
        const { content } = use().adapters;
        expect(content.listSearchTerms().length).toBeGreaterThan(0);
        content.replaceAll(emptyBundle(), META);
        expect(content.listSearchTerms()).toEqual([]);
      });
    });

    describe('search', () => {
      it('finds theory ignoring accents and case', () => {
        const { content } = use().adapters;
        const hits = content.search('CONDICIONALES', { limit: 10 });
        expect(hits.find((h) => h.kind === 'theory')).toMatchObject({ refId: 'grammar-conditionals', title: 'Conditionals' });
        expect(content.search('condicional', { limit: 10 }).some((h) => h.refId === 'grammar-conditionals')).toBe(true);
      });

      it('matches prefixes', () => {
        const { content } = use().adapters;
        expect(content.search('conditio', { limit: 10 }).some((h) => h.refId === 'grammar-conditionals')).toBe(true);
      });

      it('returns hit shape with a highlighted snippet', () => {
        const { content } = use().adapters;
        const hit = content.search('condicional', { limit: 10 }).find((h) => h.refId === 'grammar-conditionals');
        expect(hit).toEqual({ kind: 'theory', refId: 'grammar-conditionals', title: 'Conditionals', snippet: expect.stringContaining('⟦'), rank: expect.any(Number) });
        expect(hit.snippet).toContain('⟧');
      });

      it('filters by kind and honours the limit', () => {
        const { content } = use().adapters;
        const all = content.search('conditionals', { limit: 10 });
        expect(new Set(all.map((h) => h.kind)).size).toBeGreaterThan(1);
        const onlyTasks = content.search('conditionals', { limit: 10, kinds: ['task'] });
        expect(onlyTasks.length).toBeGreaterThan(0);
        expect(onlyTasks.every((h) => h.kind === 'task')).toBe(true);
        expect(content.search('conditionals', { limit: 1 })).toHaveLength(1);
      });

      it('resolves vocabulary hits to the card front', () => {
        const { content } = use().adapters;
        const bundle = emptyBundle();
        bundle.decks = [{ id: 'collocations', title: 'Collocations', payload: {}, sortOrder: 0 }];
        bundle.cards = [{ id: 'col-1', deck: 'collocations', payload: { front: 'make a decision', back: 'tomar una decisión' }, sortOrder: 0 }];
        bundle.searchDocs = [{ kind: 'vocab', refId: 'col-1', title: 'make a decision', body: 'tomar una decisión', tags: 'collocations' }];
        content.replaceAll(bundle, META);
        expect(content.search('decision', { limit: 5 })).toMatchObject([{ kind: 'vocab', refId: 'col-1', title: 'make a decision' }]);
      });

      it('matches tags', () => {
        const { content } = use().adapters;
        const bundle = emptyBundle();
        bundle.searchDocs = [{ kind: 'theory', refId: 'x', title: 'Alpha', body: 'beta', tags: 'gerunds-infinitives' }];
        content.replaceAll(bundle, META);
        expect(content.search('gerunds', { limit: 5 }).map((h) => h.refId)).toEqual(['x']);
      });

      it.each([
        ['double quote', 'cond"itional'],
        ['unbalanced quote', '"conditional'],
        ['star', '*'],
        ['trailing star', 'cond*'],
        ['NEAR', 'NEAR(conditional, if)'],
        ['OR', 'if OR when'],
        ['AND NOT', 'if AND NOT when'],
        ['colon', 'title:conditional'],
        ['parentheses', '(conditional'],
        ['caret', '^conditional'],
        ['minus', '-conditional'],
        ['only punctuation', '"*()-:^'],
        ['empty', ''],
        ['blank', '   '],
      ])('does not break on %s', (_name, query) => {
        const { content } = use().adapters;
        expect(() => content.search(query, { limit: 5 })).not.toThrow();
        expect(Array.isArray(content.search(query, { limit: 5 }))).toBe(true);
      });

      it('treats operators as plain words and ignores queries with no word characters', () => {
        const { content } = use().adapters;
        expect(content.search('"*()', { limit: 5 })).toEqual([]);
        expect(content.search('', { limit: 5 })).toEqual([]);
      });

      it('uses at most 8 tokens', () => {
        const { content } = use().adapters;
        const query = 'conditionals if if if if if if if zzzzzzzz';
        expect(content.search(query, { limit: 5 }).length).toBeGreaterThan(0);
      });

      it('finds nothing for words that are not indexed', () => {
        const { content } = use().adapters;
        expect(content.search('xylophone', { limit: 5 })).toEqual([]);
      });
    });
  });
}
