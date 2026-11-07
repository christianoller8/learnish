import { describe, expect, it } from 'vitest';
import { historyDelta, historySummary, writingHistoryPoints } from './history.js';

const scores = (a, b, c, d) => ({ grammar: { score: a }, vocabulary: { score: b }, organisation: { score: c }, content: { score: d } });
const sub = (id, submittedAt, extra = {}) => ({ id, status: 'submitted', wordCount: 160, submittedAt, selfTotal: null, ai: { status: 'none', feedback: null }, ...extra });

describe('writingHistoryPoints', () => {
  it('turns submissions into points ordered by delivery date', () => {
    const points = writingHistoryPoints([sub(2, 2000, { selfTotal: 14 }), sub(1, 1000, { selfTotal: 11 })]);
    expect(points.map((p) => p.id)).toEqual([1, 2]);
    expect(points.map((p) => p.self)).toEqual([11, 14]);
  });

  it('leaves drafts and texts without words out', () => {
    const points = writingHistoryPoints([sub(1, 1000, { selfTotal: 11 }), sub(2, 2000, { status: 'draft', selfTotal: 15 }), sub(3, 3000, { wordCount: 0, selfTotal: 15 })]);
    expect(points.map((p) => p.id)).toEqual([1]);
  });

  it('adds the four AI scores only when the feedback is done', () => {
    const points = writingHistoryPoints([
      sub(1, 1000, { selfTotal: 12, ai: { status: 'done', feedback: { scores: scores(3, 4, 3, 4) } } }),
      sub(2, 2000, { selfTotal: 13, ai: { status: 'error', feedback: null } }),
      sub(3, 3000, { selfTotal: 14, ai: { status: 'pending', feedback: null } }),
    ]);
    expect(points.map((p) => p.ai)).toEqual([14, null, null]);
  });

  it('survives an AI feedback with missing or broken scores', () => {
    const points = writingHistoryPoints([sub(1, 1000, { ai: { status: 'done', feedback: {} } }), sub(2, 2000, { ai: { status: 'done', feedback: { scores: { grammar: { score: 'x' } } } } })]);
    expect(points.map((p) => p.ai)).toEqual([null, null]);
  });

  it('keeps an unscored delivery as a point without values', () => {
    const [point] = writingHistoryPoints([sub(1, 1000)]);
    expect(point).toMatchObject({ id: 1, self: null, ai: null, wordCount: 160 });
  });

  it('copes with an empty or missing list', () => {
    expect(writingHistoryPoints([])).toEqual([]);
    expect(writingHistoryPoints(undefined)).toEqual([]);
  });
});

describe('historyDelta', () => {
  const points = writingHistoryPoints([sub(1, 1000, { selfTotal: 11 }), sub(2, 2000), sub(3, 3000, { selfTotal: 14 })]);
  it('compares the last value with the first one of a source', () => {
    expect(historyDelta(points, 'self')).toBe(3);
  });
  it('needs two values', () => {
    expect(historyDelta(points, 'ai')).toBeNull();
    expect(historyDelta(points.slice(0, 1), 'self')).toBeNull();
  });
});

describe('historySummary', () => {
  it('says how the score moved', () => {
    const points = writingHistoryPoints([sub(1, 1000, { selfTotal: 11 }), sub(2, 2000, { selfTotal: 14 })]);
    expect(historySummary(points)).toBe('Autoevaluación: de 11 a 14 en 2 entregas (+3 desde la primera).');
  });

  it('mentions both sources when both move', () => {
    const points = writingHistoryPoints([
      sub(1, 1000, { selfTotal: 11, ai: { status: 'done', feedback: { scores: scores(2, 3, 3, 3) } } }),
      sub(2, 2000, { selfTotal: 10, ai: { status: 'done', feedback: { scores: scores(3, 4, 4, 4) } } }),
    ]);
    expect(historySummary(points)).toBe('Autoevaluación: de 11 a 10 en 2 entregas (-1 desde la primera). Nota de la IA: de 11 a 15 en 2 entregas (+4 desde la primera).');
  });

  it('asks for another version with a single delivery', () => {
    expect(historySummary(writingHistoryPoints([sub(1, 1000, { selfTotal: 11 })]))).toBe('Entrega otra versión para ver tu evolución.');
  });

  it('is empty without points', () => {
    expect(historySummary([])).toBe('');
  });
});
