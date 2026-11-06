import { describe, expect, it } from 'vitest';
import { PAPER_ORDER, estimatedMinutes, nextTask, paperOfType, routeForTask, stickerFor, typeLabel } from './taskMeta.js';

describe('routeForTask', () => {
  it('sends objective tasks to the player and productive ones to their own screens', () => {
    expect(routeForTask('rue.p2', 'rue-p2-001')).toBe('/practice/task/rue-p2-001');
    expect(routeForTask('listening.p3', 'listening-p3-001')).toBe('/practice/task/listening-p3-001');
    expect(routeForTask('drill', 'mt-conditionals')).toBe('/practice/task/mt-conditionals');
    expect(routeForTask('writing.p1', 'writing-p1-001')).toBe('/writing/task/writing-p1-001');
    expect(routeForTask('speaking.p3', 'speaking-p3-001')).toBe('/speaking/task/speaking-p3-001');
  });
});

describe('paperOfType', () => {
  it('maps task types to their paper', () => {
    expect(paperOfType('rue.p6')).toBe('rue');
    expect(paperOfType('listening.p1')).toBe('listening');
    expect(paperOfType('writing.p2')).toBe('writing');
    expect(paperOfType('speaking.p4')).toBe('speaking');
    expect(paperOfType('drill')).toBe('rue');
  });
  it('keeps the four papers in exam order', () => {
    expect(PAPER_ORDER).toEqual(['rue', 'listening', 'writing', 'speaking']);
  });
});

describe('estimatedMinutes', () => {
  it('gives a plausible duration per type and a default for unknown ones', () => {
    expect(estimatedMinutes('rue.p5')).toBeGreaterThan(estimatedMinutes('rue.p2'));
    expect(estimatedMinutes('writing.p1')).toBe(40);
    expect(estimatedMinutes('unknown')).toBe(10);
  });
});

describe('typeLabel', () => {
  it('uses the official English names', () => {
    expect(typeLabel('rue.p4')).toEqual({ part: 'Part 4', name: 'Key word transformation' });
    expect(typeLabel('speaking.p2').name).toBe('Long turn');
  });
});

describe('nextTask', () => {
  const tasks = [
    { id: 'a', status: 'completed' },
    { id: 'b', status: 'started' },
    { id: 'c', status: 'new' },
  ];
  it('prefers the first task not completed yet', () => {
    expect(nextTask(tasks)?.id).toBe('b');
  });
  it('returns null when everything is done', () => {
    expect(nextTask([{ id: 'a', status: 'completed' }])).toBeNull();
  });
});

describe('stickerFor', () => {
  const page = { stickers: [{ number: 4, taskId: 'x', obtainedAt: 10, score: 7, maxScore: 8 }, { number: 5, taskId: 'y', obtainedAt: null }] };
  it('finds the album sticker of a task', () => {
    expect(stickerFor(page, 'y')?.number).toBe(5);
    expect(stickerFor(page, 'zzz')).toBeNull();
    expect(stickerFor(null, 'x')).toBeNull();
  });
});
