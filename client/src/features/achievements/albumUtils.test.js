import { describe, expect, it } from 'vitest';
import { badgeEntries, defaultPageId, filterBadges, findSticker, groupAlbumPages, newNumbers, pageStats, partLabel, stickerProps, stripFor, taskRoute } from './albumUtils.js';

const page = (id, component, stickers) => ({ id, titleEs: id, component, stickers });
const st = (number, taskId, extra = {}) => ({ number, taskId, title: `T${number}`, obtainedAt: null, score: null, maxScore: null, variant: 'reading', component: 'reading', isNew: false, ...extra });

const album = {
  total: 5,
  obtained: 2,
  pages: [
    page('rue.p1', 'reading', [st(1, 'rue-p1-001', { obtainedAt: 5, score: 7, maxScore: 8, isNew: true }), st(2, 'rue-p1-002', { obtainedAt: 6, score: 8, maxScore: 8 })]),
    page('rue.p2', 'use-of-english', [st(3, 'rue-p2-001', { variant: 'use-of-english', component: 'use-of-english' })]),
    page('drill', 'use-of-english', [st(4, 'mt-conditionals', { variant: 'paper', component: 'use-of-english', title: 'Conditionals mini-test' })]),
    page('exam', null, [st(5, 'mock-1', { variant: 'ink', component: null, title: 'Simulacro completo 1' })]),
  ],
  recent: [],
};

describe('stickerProps', () => {
  it('uses the component variant and component for practice tasks', () => {
    expect(stickerProps(album.pages[0].stickers[0], album.pages[0])).toMatchObject({
      variant: 'component', component: 'reading', number: 1, score: 7, maxScore: 8, isNew: true, titleLang: 'en', meta: 'Part 1, 88 %',
    });
  });
  it('keeps paper and ink variants and drops the component face for them', () => {
    expect(stickerProps(album.pages[2].stickers[0], album.pages[2])).toMatchObject({ variant: 'paper', meta: 'Mini-test' });
    const ink = stickerProps({ ...album.pages[3].stickers[0], obtainedAt: 9, score: 168, maxScore: 190 }, album.pages[3]);
    expect(ink).toMatchObject({ variant: 'ink', big: 168 });
  });
  it('accepts the literal variant "component" too', () => {
    expect(stickerProps(st(9, 'x', { variant: 'component', component: 'listening' }), page('listening.p2', 'listening', [])).component).toBe('listening');
  });
});

describe('partLabel', () => {
  it('turns page ids into short labels', () => {
    expect(partLabel('rue.p4')).toBe('Part 4');
    expect(partLabel('listening.p2')).toBe('Part 2');
    expect(partLabel('drill')).toBe('Mini-test');
    expect(partLabel('exam')).toBe('Simulacro');
  });
});

describe('pageStats', () => {
  it('counts obtained stickers and flags a complete page', () => {
    expect(pageStats(album.pages[0])).toEqual({ total: 2, obtained: 2, complete: true });
    expect(pageStats(album.pages[1])).toEqual({ total: 1, obtained: 0, complete: false });
    expect(pageStats({ stickers: [] })).toEqual({ total: 0, obtained: 0, complete: false });
  });
});

describe('taskRoute', () => {
  it('points each page kind to the right player', () => {
    expect(taskRoute('rue.p2', 'rue-p2-001')).toBe('/practice/task/rue-p2-001');
    expect(taskRoute('listening.p1', 'l1')).toBe('/practice/task/l1');
    expect(taskRoute('writing.p1', 'w1')).toBe('/writing/task/w1');
    expect(taskRoute('speaking.p3', 's3')).toBe('/speaking/task/s3');
    expect(taskRoute('drill', 'mt-x', '/achievements')).toBe('/practice/task/mt-x?mode=minitest&return=%2Fachievements');
    expect(taskRoute('exam', 'mock-1')).toBe('/exams');
  });
});

describe('findSticker', () => {
  it('finds a sticker and its page by number', () => {
    expect(findSticker(album, 3)).toMatchObject({ page: { id: 'rue.p2' }, sticker: { taskId: 'rue-p2-001' } });
    expect(findSticker(album, 99)).toBeNull();
  });
});

describe('defaultPageId', () => {
  it('opens the first page that still has gaps, or the first page when all are full', () => {
    expect(defaultPageId(album)).toBe('rue.p2');
    expect(defaultPageId({ pages: [album.pages[0]] })).toBe('rue.p1');
    expect(defaultPageId({ pages: [] })).toBeNull();
  });
});

describe('groupAlbumPages', () => {
  it('groups pages by paper using the title before the middle dot and labels each with its part', () => {
    const pages = [
      { id: 'rue.p1', titleEs: 'Reading y Use of English · Parte 1' },
      { id: 'rue.p2', titleEs: 'Reading y Use of English · Parte 2' },
      { id: 'listening.p1', titleEs: 'Listening · Parte 1' },
      { id: 'drill', titleEs: 'Teoría' },
      { id: 'exam', titleEs: 'Simulacros' },
    ];
    const groups = groupAlbumPages(pages);
    expect(groups.map((g) => g.label)).toEqual(['Reading y Use of English', 'Listening', null]);
    expect(groups[0].items.map((i) => i.label)).toEqual(['Parte 1', 'Parte 2']);
    expect(groups[2].items.map((i) => i.label)).toEqual(['Teoría', 'Simulacros']);
  });
});

describe('newNumbers', () => {
  it('collects the numbers flagged as new', () => {
    expect([...newNumbers(album)]).toEqual([1]);
  });
});

describe('badgeEntries and filterBadges', () => {
  const badges = [
    { id: 'a', name: 'A', tier: 'bronze', icon: 'star', unlockedAt: 10, progress: null, xp: 25, descriptionEs: 'x' },
    { id: 'b', name: 'B', tier: 'silver', icon: 'flame', unlockedAt: null, progress: { current: 2, target: 7 }, xp: 50, descriptionEs: 'y' },
  ];
  it('numbers badges 1..n in server order and adds a tier label', () => {
    const entries = badgeEntries(badges);
    expect(entries.map((b) => b.number)).toEqual([1, 2]);
    expect(entries[1]).toMatchObject({ tierLabel: 'Plata', unlocked: false });
  });
  it('filters by conquered state', () => {
    const entries = badgeEntries(badges);
    expect(filterBadges(entries, 'all')).toHaveLength(2);
    expect(filterBadges(entries, 'unlocked').map((b) => b.id)).toEqual(['a']);
    expect(filterBadges(entries, 'locked').map((b) => b.id)).toEqual(['b']);
  });
});

describe('stripFor', () => {
  const plan = { items: [{ albumNumber: 3, stickerObtained: false, route: '/practice/task/rue-p2-001' }, { albumNumber: 1, stickerObtained: true, route: '/x' }, { albumNumber: null }] };
  it('shows the recent stickers and the slots of the plan tasks', () => {
    const strip = stripFor({ ...album, recent: [{ number: 1, taskId: 'rue-p1-001', component: 'reading', variant: 'reading', isNew: true }] }, plan);
    expect(strip.stickers.map((s) => s.number)).toEqual([1]);
    expect(strip.slots).toEqual([{ number: 3, href: '/practice/task/rue-p2-001' }]);
    expect(strip.empty).toBe(false);
  });
  it('fills eight numbered slots when nothing is stuck yet', () => {
    const blank = { ...album, obtained: 0, recent: [], pages: album.pages.map((p) => ({ ...p, stickers: p.stickers.map((x) => ({ ...x, obtainedAt: null })) })) };
    const strip = stripFor(blank, { items: [] });
    expect(strip.empty).toBe(true);
    expect(strip.slots.map((s) => s.number)).toEqual([1, 2, 3, 4, 5]);
  });
});
