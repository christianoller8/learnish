// Contracts of the small repositories: theory progress, content flags and stored daily plans.
import { expect, it } from 'vitest';
import { contractSuite, day } from './support.js';

/** Contract of TheoryProgressRepository (adapters.theory). */
export function runTheoryContract(label, makeAdapters) {
  contractSuite(`TheoryProgressRepository contract: ${label}`, makeAdapters, (use) => {
    it('marks a topic as read once', () => {
      const { theory } = use().adapters;
      expect(theory.markRead('grammar-conditionals', 100)).toBe(true);
      expect(theory.markRead('grammar-conditionals', 200)).toBe(false);
      expect(theory.listRead()).toEqual([{ topicId: 'grammar-conditionals', readAt: 100 }]);
    });

    it('lists the read topics ordered by time', () => {
      const { theory } = use().adapters;
      theory.markRead('b', 200);
      theory.markRead('a', 100);
      theory.markRead('c', 200);
      expect(theory.listRead()).toEqual([
        { topicId: 'a', readAt: 100 },
        { topicId: 'b', readAt: 200 },
        { topicId: 'c', readAt: 200 },
      ]);
    });

    it('is empty at first', () => {
      expect(use().adapters.theory.listRead()).toEqual([]);
    });
  });
}

/** Contract of FlagRepository (adapters.flags). */
export function runFlagsContract(label, makeAdapters) {
  contractSuite(`FlagRepository contract: ${label}`, makeAdapters, (use) => {
    it('stores a flag and lists the newest first', () => {
      const { flags } = use().adapters;
      const first = flags.create({ taskId: 'rue-p2-001', questionId: 'rue-p2-001.3', response: 'whilst', note: 'also valid', at: 100 });
      const second = flags.create({ taskId: 'rue-p5-001', questionId: null, response: null, note: '', at: 200 });
      expect(second).toBeGreaterThan(first);
      expect(flags.list(10)).toEqual([
        { id: second, taskId: 'rue-p5-001', questionId: null, response: null, note: '', createdAt: 200 },
        { id: first, taskId: 'rue-p2-001', questionId: 'rue-p2-001.3', response: 'whilst', note: 'also valid', createdAt: 100 },
      ]);
    });

    it('honours the limit and breaks ties by id', () => {
      const { flags } = use().adapters;
      const a = flags.create({ taskId: 't', questionId: null, response: null, note: 'a', at: 100 });
      const b = flags.create({ taskId: 't', questionId: null, response: null, note: 'b', at: 100 });
      expect(flags.list(1).map((f) => f.id)).toEqual([b]);
      expect(flags.list(5).map((f) => f.id)).toEqual([b, a]);
    });
  });
}

/** Contract of PlanRepository (adapters.plans). */
export function runPlansContract(label, makeAdapters) {
  contractSuite(`PlanRepository contract: ${label}`, makeAdapters, (use) => {
    it('returns null for a day without plan', () => {
      expect(use().adapters.plans.get(day(1))).toBeNull();
    });

    it('saves and reads a plan with its nested structure', () => {
      const { plans } = use().adapters;
      const plan = { day: day(1), generatedAt: 123, plan: { phase: 'foundation', items: [{ id: 'srs-errors:1', target: 5 }], nested: { a: [1, 2, { b: null }] } } };
      plans.save(plan);
      expect(plans.get(day(1))).toEqual(plan);
      expect(plans.get(day(2))).toBeNull();
    });

    it('replaces the plan of the same day', () => {
      const { plans } = use().adapters;
      plans.save({ day: day(1), generatedAt: 1, plan: { v: 1 } });
      plans.save({ day: day(1), generatedAt: 2, plan: { v: 2 } });
      expect(plans.get(day(1))).toEqual({ day: day(1), generatedAt: 2, plan: { v: 2 } });
    });
  });
}
