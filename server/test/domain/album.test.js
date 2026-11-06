import { describe, expect, it } from 'vitest';
import { PAGE_ORDER, buildAlbum, buildSlots } from '../../src/domain/album.js';

const task = (id, type, sortOrder, pool = 'practice', title = id) => ({ id, type, pool, title, sortOrder });
const TASKS = [
  task('rue-p2-001', 'rue.p2', 0), task('rue-p1-002', 'rue.p1', 1), task('rue-p1-001', 'rue.p1', 0),
  task('mock1-rue-p1', 'rue.p1', 5, 'mock'),
  task('listening-p1-001', 'listening.p1', 0), task('writing-p1-001', 'writing.p1', 0), task('speaking-p1-001', 'speaking.p1', 0),
  task('mt-conditionals', 'drill', 0, 'minitest', 'Conditionals'),
];
const EXAMS = [{ id: 'mock-2', title: 'Simulacro 2', sortOrder: 1 }, { id: 'mock-1', title: 'Simulacro 1', sortOrder: 0 }];

describe('album slots', () => {
  it('orders pages as in ARCHITECTURE §6.14', () => {
    expect(PAGE_ORDER).toEqual(['rue.p1', 'rue.p2', 'rue.p3', 'rue.p4', 'rue.p5', 'rue.p6', 'rue.p7', 'listening.p1', 'listening.p2', 'listening.p3', 'listening.p4', 'writing.p1', 'writing.p2', 'speaking.p1', 'speaking.p2', 'speaking.p3', 'speaking.p4', 'drill', 'exam']);
  });

  it('numbers practice tasks, mini-tests and exams globally, skipping mock tasks', () => {
    const slots = buildSlots(TASKS, EXAMS);
    expect(slots.map((s) => [s.number, s.taskId])).toEqual([
      [1, 'rue-p1-001'], [2, 'rue-p1-002'], [3, 'rue-p2-001'], [4, 'listening-p1-001'], [5, 'writing-p1-001'], [6, 'speaking-p1-001'], [7, 'mt-conditionals'], [8, 'mock-1'], [9, 'mock-2'],
    ]);
  });

  it('gives each slot its variant and component', () => {
    const slots = Object.fromEntries(buildSlots(TASKS, EXAMS).map((s) => [s.taskId, s]));
    expect(slots['rue-p1-001']).toMatchObject({ variant: 'reading', component: 'reading', pageId: 'rue.p1' });
    expect(slots['rue-p2-001']).toMatchObject({ variant: 'use-of-english', component: 'use-of-english' });
    expect(slots['writing-p1-001'].variant).toBe('writing');
    expect(slots['mt-conditionals']).toMatchObject({ variant: 'paper', component: 'use-of-english', pageId: 'drill' });
    expect(slots['mock-1']).toMatchObject({ variant: 'ink', component: null, pageId: 'exam' });
  });
});

describe('buildAlbum', () => {
  const obtained = {
    'rue-p1-001': { obtainedAt: 100, score: 8, maxScore: 8 },
    'rue-p2-001': { obtainedAt: 300, score: 5, maxScore: 8 },
    'mock-1': { obtainedAt: 200, score: null, maxScore: null },
  };

  it('builds the pages with their stickers, only for pages that have slots', () => {
    const album = buildAlbum({ tasks: TASKS, exams: EXAMS, obtained, albumSeenAt: null, badges: { total: 25, obtained: 3 } });
    expect(album.total).toBe(9);
    expect(album.obtained).toBe(3);
    expect(album.pages.map((p) => p.id)).toEqual(['rue.p1', 'rue.p2', 'listening.p1', 'writing.p1', 'speaking.p1', 'drill', 'exam']);
    expect(album.pages[0]).toMatchObject({ id: 'rue.p1', component: 'reading' });
    expect(album.pages[0].stickers[0]).toEqual({ number: 1, taskId: 'rue-p1-001', title: 'rue-p1-001', obtainedAt: 100, score: 8, maxScore: 8, variant: 'reading', component: 'reading', isNew: true });
    expect(album.pages[0].stickers[1]).toMatchObject({ number: 2, obtainedAt: null, isNew: false });
    expect(album.badgePage).toEqual({ total: 25, obtained: 3 });
  });

  it('flags as new only the stickers obtained after the album was last seen', () => {
    const album = buildAlbum({ tasks: TASKS, exams: EXAMS, obtained, albumSeenAt: 150, badges: { total: 25, obtained: 0 } });
    const flags = Object.fromEntries(album.pages.flatMap((p) => p.stickers).map((s) => [s.taskId, s.isNew]));
    expect(flags['rue-p1-001']).toBe(false);
    expect(flags['rue-p2-001']).toBe(true);
    expect(flags['mock-1']).toBe(true);
    expect(album.albumSeenAt).toBe(150);
  });

  it('lists the 8 most recent stickers first', () => {
    const many = {};
    const tasks = [];
    for (let i = 0; i < 10; i += 1) {
      tasks.push(task(`rue-p1-${String(i).padStart(3, '0')}`, 'rue.p1', i));
      many[`rue-p1-${String(i).padStart(3, '0')}`] = { obtainedAt: 1000 + i, score: 1, maxScore: 1 };
    }
    const album = buildAlbum({ tasks, exams: [], obtained: many, albumSeenAt: null, badges: { total: 25, obtained: 0 } });
    expect(album.recent).toHaveLength(8);
    expect(album.recent[0]).toMatchObject({ taskId: 'rue-p1-009', variant: 'reading', component: 'reading', obtainedAt: 1009, isNew: true });
    expect(album.recent[7].taskId).toBe('rue-p1-002');
  });

  it('is empty without content', () => {
    expect(buildAlbum({ tasks: [], exams: [], obtained: {}, albumSeenAt: null, badges: { total: 25, obtained: 0 } })).toMatchObject({ total: 0, obtained: 0, pages: [], recent: [] });
  });
});
