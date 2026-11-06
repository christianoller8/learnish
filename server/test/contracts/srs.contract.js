import { expect, it } from 'vitest';
import { contractSuite, day } from './support.js';

const card = (over = {}) => ({ kind: 'error', refId: 'rue-p2-001.1', box: 1, dueDay: day(2), createdAt: 1000, createdDay: day(1), ...over });

/** Contract of SrsRepository (adapters.srs). */
export function runSrsContract(label, makeAdapters) {
  contractSuite(`SrsRepository contract: ${label}`, makeAdapters, (use) => {
    it('inserts a card with defaults and reads it back by key and id', () => {
      const { srs } = use().adapters;
      const created = srs.upsert(card());
      expect(created).toEqual({
        id: expect.any(Number), kind: 'error', refId: 'rue-p2-001.1', box: 1, dueDay: day(2), retired: false, lapses: 0, reviews: 0,
        createdAt: 1000, lastReviewedAt: null,
      });
      expect(srs.get('error', 'rue-p2-001.1')).toEqual(created);
      expect(srs.getById(created.id)).toEqual(created);
      expect(srs.get('vocab', 'rue-p2-001.1')).toBeNull();
      expect(srs.getById(999)).toBeNull();
    });

    it('upserts by (kind, refId) keeping the id and the creation data', () => {
      const { srs } = use().adapters;
      const first = srs.upsert(card());
      const second = srs.upsert(card({ box: 3, dueDay: day(9), lapses: 1, reviews: 2, lastReviewedAt: 5000, createdAt: 9999, createdDay: day(7) }));
      expect(second).toEqual({ ...first, box: 3, dueDay: day(9), lapses: 1, reviews: 2, lastReviewedAt: 5000 });
    });

    it('keeps the optional fields that an update leaves out', () => {
      const { srs } = use().adapters;
      srs.upsert(card({ retired: true, lapses: 4, reviews: 7, lastReviewedAt: 300 }));
      const updated = srs.upsert(card({ box: 2 }));
      expect(updated).toMatchObject({ box: 2, retired: true, lapses: 4, reviews: 7, lastReviewedAt: 300 });
      expect(srs.upsert(card({ retired: false })).retired).toBe(false);
    });

    it('treats the same refId of different kinds as different cards', () => {
      const { srs } = use().adapters;
      const a = srs.upsert(card({ kind: 'error', refId: 'x' }));
      const b = srs.upsert(card({ kind: 'vocab', refId: 'x' }));
      expect(a.id).not.toBe(b.id);
    });

    it('rejects a box outside 1..6', () => {
      const { srs } = use().adapters;
      expect(() => srs.upsert(card({ box: 0 }))).toThrow();
      expect(() => srs.upsert(card({ box: 7 }))).toThrow();
    });

    it('lists due cards of a kind: not retired, due on or before today, ordered by day then box', () => {
      const { srs } = use().adapters;
      srs.upsert(card({ refId: 'late', dueDay: day(5), box: 1 }));
      srs.upsert(card({ refId: 'early-high', dueDay: day(3), box: 3 }));
      srs.upsert(card({ refId: 'early-low', dueDay: day(3), box: 1 }));
      srs.upsert(card({ refId: 'future', dueDay: day(9) }));
      srs.upsert(card({ refId: 'retired', dueDay: day(1), retired: true }));
      srs.upsert(card({ kind: 'vocab', refId: 'other-kind', dueDay: day(1) }));
      expect(srs.listDue('error', day(5), 10).map((c) => c.refId)).toEqual(['early-low', 'early-high', 'late']);
      expect(srs.listDue('error', day(5), 2).map((c) => c.refId)).toEqual(['early-low', 'early-high']);
      expect(srs.listDue('error', day(2), 10)).toEqual([]);
    });

    it('summarises total, due and retired cards of a kind', () => {
      const { srs } = use().adapters;
      expect(srs.summary('error', day(5))).toEqual({ total: 0, due: 0, retired: 0 });
      srs.upsert(card({ refId: 'a', dueDay: day(4) }));
      srs.upsert(card({ refId: 'b', dueDay: day(5) }));
      srs.upsert(card({ refId: 'c', dueDay: day(6) }));
      srs.upsert(card({ refId: 'd', dueDay: day(1), retired: true }));
      srs.upsert(card({ kind: 'vocab', refId: 'v' }));
      expect(srs.summary('error', day(5))).toEqual({ total: 4, due: 2, retired: 1 });
    });

    it('counts cards created on a day and lists reference ids by kind', () => {
      const { srs } = use().adapters;
      srs.upsert(card({ kind: 'vocab', refId: 'v2', createdDay: day(3) }));
      srs.upsert(card({ kind: 'vocab', refId: 'v1', createdDay: day(3) }));
      srs.upsert(card({ kind: 'vocab', refId: 'v3', createdDay: day(4) }));
      srs.upsert(card({ kind: 'error', refId: 'e1', createdDay: day(3) }));
      expect(srs.countCreatedOn('vocab', day(3))).toBe(2);
      expect(srs.countCreatedOn('vocab', day(5))).toBe(0);
      expect(srs.listRefIds('vocab')).toEqual(['v2', 'v1', 'v3']);
      expect(srs.listRefIds('error')).toEqual(['e1']);
    });

    it('stores reviews and counts them by kind and day', () => {
      const { srs } = use().adapters;
      const vocab = srs.upsert(card({ kind: 'vocab', refId: 'v1' }));
      const error = srs.upsert(card({ kind: 'error', refId: 'e1' }));
      const review = (c, grade, dayKey) => srs.insertReview({ cardId: c.id, kind: c.kind, grade, boxBefore: 1, boxAfter: 2, reviewedAt: 10, dayKey });
      expect(review(vocab, 'good', day(1))).toBeGreaterThan(0);
      review(vocab, 'again', day(1));
      review(vocab, 'easy', day(2));
      review(error, 'good', day(1));
      expect(srs.countReviews({ kind: 'vocab' })).toBe(3);
      expect(srs.countReviews({ kind: 'vocab', day: day(1) })).toBe(2);
      expect(srs.countReviews({ kind: 'error', day: day(2) })).toBe(0);
    });

    it('refuses a review of a card that does not exist or with an unknown grade', () => {
      const { srs } = use().adapters;
      const c = srs.upsert(card());
      expect(() => srs.insertReview({ cardId: 999, kind: 'error', grade: 'good', boxBefore: 1, boxAfter: 2, reviewedAt: 1, dayKey: day(1) })).toThrow();
      expect(() => srs.insertReview({ cardId: c.id, kind: 'error', grade: 'perfect', boxBefore: 1, boxAfter: 2, reviewedAt: 1, dayKey: day(1) })).toThrow();
    });
  });
}
