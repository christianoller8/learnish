import { describe, expect, it } from 'vitest';
import { correctionNotice, filterGoTo, findSticker, flattenGroups, parseStickerQuery, routeForSticker, splitHighlights } from './search.js';

describe('parseStickerQuery', () => {
  it('reads #N with leading zeros and optional spaces', () => {
    expect(parseStickerQuery('#052')).toBe(52);
    expect(parseStickerQuery(' # 7 ')).toBe(7);
    expect(parseStickerQuery('#1')).toBe(1);
  });
  it('ignores everything else', () => {
    expect(parseStickerQuery('52')).toBeNull();
    expect(parseStickerQuery('#')).toBeNull();
    expect(parseStickerQuery('#000')).toBeNull();
    expect(parseStickerQuery('#1234')).toBeNull();
    expect(parseStickerQuery('cond')).toBeNull();
  });
});

describe('filterGoTo', () => {
  it('returns every command for an empty query', () => {
    expect(filterGoTo('').length).toBeGreaterThanOrEqual(10);
  });
  it('ignores case and accents', () => {
    expect(filterGoTo('TEORIA').map((i) => i.id)).toContain('go-theory');
    expect(filterGoTo('práctica').map((i) => i.id)).toContain('go-practice');
    expect(filterGoTo('zzzz')).toEqual([]);
  });
  it('always keeps Pruebas reachable', () => {
    expect(filterGoTo('pruebas').map((i) => i.route)).toContain('/sandbox');
  });
});

describe('sticker lookup', () => {
  const album = { pages: [{ stickers: [{ number: 1, taskId: 'rue-p1-001', component: 'reading' }, { number: 52, taskId: 'w1', component: 'writing' }] }] };
  it('finds a sticker by number', () => {
    expect(findSticker(album, 52)).toMatchObject({ taskId: 'w1' });
    expect(findSticker(album, 99)).toBeNull();
    expect(findSticker(undefined, 1)).toBeNull();
  });
  it('maps stickers to the right player route', () => {
    expect(routeForSticker({ taskId: 'a', component: 'reading' })).toBe('/practice/task/a');
    expect(routeForSticker({ taskId: 'a', component: 'listening' })).toBe('/practice/task/a');
    expect(routeForSticker({ taskId: 'a', component: 'writing' })).toBe('/writing/task/a');
    expect(routeForSticker({ taskId: 'a', component: 'speaking' })).toBe('/speaking/task/a');
    expect(routeForSticker({ taskId: 'a', variant: 'paper' })).toBe('/practice/task/a?mode=minitest');
    expect(routeForSticker({ taskId: 'a', variant: 'ink' })).toBe('/exams');
  });
});

describe('splitHighlights', () => {
  it('splits ⟦match⟧ markers into segments without using HTML', () => {
    expect(splitHighlights('uses ⟦if⟧ and ⟦unless⟧ here')).toEqual([
      { text: 'uses ', mark: false },
      { text: 'if', mark: true },
      { text: ' and ', mark: false },
      { text: 'unless', mark: true },
      { text: ' here', mark: false },
    ]);
    expect(splitHighlights('<b>plain</b>')).toEqual([{ text: '<b>plain</b>', mark: false }]);
    expect(splitHighlights('')).toEqual([]);
  });
});

describe('flattenGroups', () => {
  it('numbers options across groups for aria-activedescendant', () => {
    const flat = flattenGroups([
      { key: 'a', label: 'A', items: [{ title: 'x' }, { title: 'y' }] },
      { key: 'b', label: 'B', items: [{ title: 'z' }] },
    ]);
    expect(flat.map((i) => i.optionId)).toEqual(['palette-opt-0', 'palette-opt-1', 'palette-opt-2']);
    expect(flat[2].group).toBe('b');
  });
});

describe('correctionNotice (R20)', () => {
  it('words the typo hint with what was typed and what is shown', () => {
    expect(correctionNotice('condicinales', 'condicionales')).toBe('Sin resultados para «condicinales». Mostrando resultados de «condicionales».');
  });
  it('trims the typed text', () => {
    expect(correctionNotice('  condicinales ', 'condicionales')).toBe('Sin resultados para «condicinales». Mostrando resultados de «condicionales».');
  });
  it('is null without a correction', () => {
    expect(correctionNotice('conditionals', null)).toBeNull();
    expect(correctionNotice('conditionals', undefined)).toBeNull();
    expect(correctionNotice('conditionals', '')).toBeNull();
  });
});
