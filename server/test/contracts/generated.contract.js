import { describe, expect, it } from 'vitest';
import { contractSuite } from './support.js';

const newTask = (over = {}) => ({
  id: 'rue-p2-ai-0001', type: 'rue.p2', title: 'A day at the market', difficulty: 2, tags: ['ai-generated', 'linkers'], topic: 'markets',
  source: { id: 'rue-p2-ai-0001', questions: [] }, publicPayload: { text: 'Hello {{1}}' }, warnings: ['short text'], model: 'claude-opus-5-5', createdAt: 1000, ...over,
});

const question = (taskId, n, over = {}) => ({
  id: `${taskId}.${n}`, taskId, n, component: 'use-of-english', format: 'text', marks: 1,
  key: { kind: 'text', answers: ['of'], singleWord: true, maxWords: null }, explanationEs: 'Se usa "of" porque sigue a un cuantificador.',
  tags: ['prepositions'], reviewMode: 'item', context: null, evidence: null, ...over,
});

const insertTask = (generated, over = {}, count = 2) => {
  const task = newTask(over);
  generated.insert(task, Array.from({ length: count }, (_, i) => question(task.id, i + 1)));
  return task;
};

/** Contract of GeneratedRepository (adapters.generated). */
export function runGeneratedContract(label, makeAdapters) {
  contractSuite(`GeneratedRepository contract: ${label}`, makeAdapters, (use) => {
    describe('sequence', () => {
      it('counts 1, 2, 3 and never goes back', () => {
        const { generated } = use().adapters;
        expect([generated.nextSequence(), generated.nextSequence(), generated.nextSequence()]).toEqual([1, 2, 3]);
      });

      it('does not reuse a number after the task is deleted', () => {
        const { generated } = use().adapters;
        generated.nextSequence();
        insertTask(generated);
        generated.remove('rue-p2-ai-0001');
        expect(generated.nextSequence()).toBe(2);
      });

      it('keeps the counter in the key-value store of the app', () => {
        const { adapters } = use();
        adapters.generated.nextSequence();
        expect(adapters.kv.get('generated_seq')).toBe('1');
      });
    });

    describe('insert and read', () => {
      it('stores a task shaped like a TaskRecord of the generated pool', () => {
        const { generated } = use().adapters;
        insertTask(generated);
        expect(generated.getTask('rue-p2-ai-0001')).toEqual({
          id: 'rue-p2-ai-0001', type: 'rue.p2', paper: 'rue', part: 2, pool: 'generated', title: 'A day at the market', difficulty: 2,
          tags: ['ai-generated', 'linkers'], topicId: null, publicPayload: { text: 'Hello {{1}}' }, privatePayload: {},
          questionIds: ['rue-p2-ai-0001.1', 'rue-p2-ai-0001.2'], sortOrder: 0,
          status: 'active', topic: 'markets', model: 'claude-opus-5-5', warnings: ['short text'], flagNote: null, createdAt: 1000, flaggedAt: null,
        });
        expect(generated.getTask('rue-p2-ai-0099')).toBeNull();
      });

      it('derives the part from the type', () => {
        const { generated } = use().adapters;
        insertTask(generated, { id: 'rue-p5-ai-0001', type: 'rue.p5' });
        expect(generated.getTask('rue-p5-ai-0001')).toMatchObject({ paper: 'rue', part: 5 });
      });

      it('keeps a null topic', () => {
        const { generated } = use().adapters;
        insertTask(generated, { topic: null });
        expect(generated.getTask('rue-p2-ai-0001').topic).toBeNull();
      });

      it('stores and returns the questions in order, evidence included', () => {
        const { generated } = use().adapters;
        const task = newTask({ id: 'rue-p5-ai-0001', type: 'rue.p5' });
        const questions = [
          question(task.id, 2, { component: 'reading', format: 'choice', key: { kind: 'choice', answer: 1, optionCount: 4 }, evidence: 'the old bridge', reviewMode: 'task', context: { passage: 'x' } }),
          question(task.id, 1, { component: 'reading', format: 'choice', key: { kind: 'choice', answer: 0, optionCount: 4 }, evidence: 'a quiet town' }),
        ];
        generated.insert(task, questions);
        expect(generated.listQuestions(task.id).map((q) => q.n)).toEqual([1, 2]);
        expect(generated.getQuestion('rue-p5-ai-0001.2')).toEqual(questions[0]);
        expect(generated.getQuestion('rue-p5-ai-0001.1').evidence).toBe('a quiet town');
        expect(generated.getQuestion('nope.1')).toBeNull();
        expect(generated.getTask(task.id).questionIds).toEqual(['rue-p5-ai-0001.1', 'rue-p5-ai-0001.2']);
      });

      it('does not leak into the curated content projection', () => {
        const { adapters } = use();
        insertTask(adapters.generated);
        expect(adapters.content.getTask('rue-p2-ai-0001')).toBeNull();
        expect(adapters.content.getQuestion('rue-p2-ai-0001.1')).toBeNull();
        expect(adapters.content.listTasks({ pool: 'practice' }).some((t) => t.id.includes('-ai-'))).toBe(false);
      });

      it('refuses an id that already exists, leaving the first task untouched', () => {
        const { generated } = use().adapters;
        insertTask(generated);
        expect(() => insertTask(generated, { title: 'other' })).toThrow();
        expect(generated.getTask('rue-p2-ai-0001').title).toBe('A day at the market');
        expect(generated.listQuestions('rue-p2-ai-0001')).toHaveLength(2);
      });

      it('is all-or-nothing: a bad question rolls the task back', () => {
        const { generated } = use().adapters;
        const task = newTask();
        expect(() => generated.insert(task, [question(task.id, 1), question(task.id, 1)])).toThrow();
        expect(generated.getTask(task.id)).toBeNull();
        expect(generated.listQuestions(task.id)).toEqual([]);
      });

      it('refuses a type outside Use of English 1-4 and Reading 5', () => {
        const { generated } = use().adapters;
        expect(() => insertTask(generated, { id: 'rue-p6-ai-0001', type: 'rue.p6' })).toThrow();
      });
    });

    describe('list', () => {
      it('lists the newest first and filters by type and status', () => {
        const { generated } = use().adapters;
        insertTask(generated, { id: 'rue-p1-ai-0001', type: 'rue.p1', createdAt: 100 });
        insertTask(generated, { id: 'rue-p2-ai-0002', type: 'rue.p2', createdAt: 300 });
        insertTask(generated, { id: 'rue-p2-ai-0003', type: 'rue.p2', createdAt: 200 });
        generated.setStatus('rue-p2-ai-0003', 'flagged', 'bad key', 400);
        expect(generated.list().map((t) => t.id)).toEqual(['rue-p2-ai-0002', 'rue-p2-ai-0003', 'rue-p1-ai-0001']);
        expect(generated.list({ type: 'rue.p2' }).map((t) => t.id)).toEqual(['rue-p2-ai-0002', 'rue-p2-ai-0003']);
        expect(generated.list({ status: 'flagged' }).map((t) => t.id)).toEqual(['rue-p2-ai-0003']);
        expect(generated.list({ type: 'rue.p1', status: 'flagged' })).toEqual([]);
      });

      it('breaks ties by insertion order, newest first', () => {
        const { generated } = use().adapters;
        insertTask(generated, { id: 'rue-p2-ai-0001', createdAt: 100 });
        insertTask(generated, { id: 'rue-p2-ai-0002', createdAt: 100 });
        expect(generated.list().map((t) => t.id)).toEqual(['rue-p2-ai-0002', 'rue-p2-ai-0001']);
      });

      it('is empty at first', () => {
        expect(use().adapters.generated.list()).toEqual([]);
      });
    });

    describe('status', () => {
      it('flags with a note and unflags clearing both fields', () => {
        const { generated } = use().adapters;
        insertTask(generated);
        expect(generated.setStatus('rue-p2-ai-0001', 'flagged', 'two answers fit', 5000)).toMatchObject({ status: 'flagged', flagNote: 'two answers fit', flaggedAt: 5000 });
        expect(generated.getTask('rue-p2-ai-0001')).toMatchObject({ status: 'flagged', flagNote: 'two answers fit', flaggedAt: 5000 });
        expect(generated.setStatus('rue-p2-ai-0001', 'active', null, 6000)).toMatchObject({ status: 'active', flagNote: null, flaggedAt: null });
      });

      it('flags without a note', () => {
        const { generated } = use().adapters;
        insertTask(generated);
        expect(generated.setStatus('rue-p2-ai-0001', 'flagged', null, 5000)).toMatchObject({ status: 'flagged', flagNote: null, flaggedAt: 5000 });
      });

      it('returns null for an unknown task and refuses an unknown status', () => {
        const { generated } = use().adapters;
        expect(generated.setStatus('rue-p2-ai-0099', 'flagged', null, 1)).toBeNull();
        insertTask(generated);
        expect(() => generated.setStatus('rue-p2-ai-0001', 'deleted', null, 1)).toThrow();
      });
    });

    describe('remove', () => {
      it('deletes the task and its questions, and only those', () => {
        const { generated } = use().adapters;
        insertTask(generated, { id: 'rue-p2-ai-0001' });
        insertTask(generated, { id: 'rue-p2-ai-0002' });
        expect(generated.remove('rue-p2-ai-0001')).toBe(true);
        expect(generated.remove('rue-p2-ai-0001')).toBe(false);
        expect(generated.getTask('rue-p2-ai-0001')).toBeNull();
        expect(generated.getQuestion('rue-p2-ai-0001.1')).toBeNull();
        expect(generated.listQuestions('rue-p2-ai-0001')).toEqual([]);
        expect(generated.listQuestions('rue-p2-ai-0002')).toHaveLength(2);
      });
    });
  });
}
