import { describe, expect, it } from 'vitest';
import { firstPending, itemComponent, planTotals, planWhy, progressLabel, taskIdFromRoute } from './planUtils.js';

const items = [
  { id: 'a', kind: 'practice-task', route: '/practice/task/rue-p2-001', estMinutes: 10, xpEstimate: 56, target: 1, progress: 0, done: false },
  { id: 'b', kind: 'srs-errors', route: '/review/errors/play', estMinutes: 4.5, xpEstimate: 24, target: 6, progress: 2, done: false },
  { id: 'c', kind: 'srs-vocab', route: '/flashcards', estMinutes: 1.5, xpEstimate: 10, target: 5, progress: 5, done: true },
];

describe('planTotals', () => {
  it('sums everything and the pending part separately', () => {
    expect(planTotals(items)).toEqual({ count: 3, pending: 2, minutes: 16, pendingMinutes: 14.5, xp: 90, pendingXp: 80 });
  });
  it('handles an empty plan', () => {
    expect(planTotals([])).toEqual({ count: 0, pending: 0, minutes: 0, pendingMinutes: 0, xp: 0, pendingXp: 0 });
    expect(planTotals(undefined).count).toBe(0);
  });
});

describe('firstPending', () => {
  it('returns the first item that is not done', () => {
    expect(firstPending(items)?.id).toBe('a');
    expect(firstPending(items.slice(2))).toBeNull();
  });
});

describe('progressLabel', () => {
  it('shows "n de m" only when there is partial progress on a multi-step item', () => {
    expect(progressLabel(items[1])).toBe('2 de 6');
    expect(progressLabel(items[0])).toBeNull();
    expect(progressLabel(items[2])).toBeNull();
  });
});

describe('taskIdFromRoute', () => {
  it('extracts the task id from a task route', () => {
    expect(taskIdFromRoute('/practice/task/rue-p2-001')).toBe('rue-p2-001');
    expect(taskIdFromRoute('/writing/task/writing-p1-001?x=1')).toBe('writing-p1-001');
    expect(taskIdFromRoute('/flashcards')).toBeNull();
  });
});

describe('itemComponent', () => {
  const album = { pages: [{ id: 'rue.p2', stickers: [{ taskId: 'rue-p2-001', component: 'use-of-english' }] }] };
  it('finds the component of a task through the album', () => {
    expect(itemComponent(items[0], album)).toBe('use-of-english');
  });
  it('maps production items by kind and gives null for the rest', () => {
    expect(itemComponent({ kind: 'writing-submit', route: '/writing/task/x' }, album)).toBe('writing');
    expect(itemComponent({ kind: 'speaking-session', route: '/speaking/task/x' }, album)).toBe('speaking');
    expect(itemComponent(items[1], album)).toBeNull();
    expect(itemComponent(items[0], undefined)).toBeNull();
  });
});

describe('planWhy', () => {
  it('explains each kind in one short sentence', () => {
    expect(planWhy(items[1], { focusComponent: 'reading' })).toMatch(/errores/i);
    expect(planWhy({ kind: 'practice-task' }, { focusComponent: 'use-of-english' }, 'use-of-english')).toBe('Use of English es tu componente más bajo.');
    expect(planWhy({ kind: 'practice-task' }, { focusComponent: 'reading' }, 'listening')).toMatch(/punto débil|cubre/i);
    expect(planWhy({ kind: 'unknown-kind' }, {})).toBe('');
  });
});
