import { describe, expect, it } from 'vitest';
import { cambridgeBand, heatLevel, heatmapGrid, lineSegments, rangeToDays, scalePosition, sortTypes, trendSummary } from './progressUtils.js';

const day = (date, firstScore, firstMax, xp = 0) => ({ date, firstScore, firstMax, accuracy: firstMax ? firstScore / firstMax : 0, xp });

describe('trendSummary', () => {
  it('compares the second half with the first, weighted by answers', () => {
    const days = [day('1', 4, 10), day('2', 5, 10), day('3', 8, 10), day('4', 9, 10)];
    const t = trendSummary(days);
    expect(t).toMatchObject({ kind: 'up', points: 40 });
    expect(t.title).toBe('Tu acierto sube 40 puntos');
  });
  it('says it goes down and stays flat', () => {
    expect(trendSummary([day('1', 9, 10), day('2', 9, 10), day('3', 5, 10), day('4', 5, 10)])).toMatchObject({ kind: 'down', points: 40 });
    expect(trendSummary([day('1', 7, 10), day('2', 7, 10)]).kind).toBe('flat');
  });
  it('needs answers in both halves', () => {
    expect(trendSummary([day('1', 0, 0), day('2', 7, 10)])).toMatchObject({ kind: 'none', title: 'Aún no hay datos suficientes para ver tu tendencia' });
    expect(trendSummary([]).kind).toBe('none');
  });
  it('uses singular for one point', () => {
    expect(trendSummary([day('1', 6, 10), day('2', 7, 10)]).title).toBe('Tu acierto sube 10 puntos');
    expect(trendSummary([day('1', 49, 100), day('2', 50, 100)]).title).toBe('Tu acierto sube 1 punto');
  });
});

describe('lineSegments', () => {
  const days = [day('1', 5, 10), day('2', 0, 0), day('3', 8, 10), day('4', 9, 10)];
  const out = lineSegments({ days, width: 400, height: 200, padding: { top: 10, right: 10, bottom: 30, left: 40 } });

  it('breaks the line where a day has no answers', () => {
    expect(out.segments).toHaveLength(2);
    expect(out.segments[0]).toHaveLength(1);
    expect(out.segments[1]).toHaveLength(2);
  });
  it('maps accuracy to y (100 % at the top, 0 % at the baseline)', () => {
    const p = out.segments[1][0];
    expect(p.y).toBeCloseTo(10 + (1 - 0.8) * 160, 5);
    expect(out.yTicks.map((t) => t.value)).toEqual([0, 50, 100]);
    expect(out.yTicks[2].y).toBeCloseTo(10, 5);
  });
  it('spreads days across the plot width', () => {
    expect(out.points[0].x).toBeCloseTo(40, 5);
    expect(out.points[3].x).toBeCloseTo(390, 5);
  });
});

describe('heatLevel', () => {
  it('buckets xp into 0 to 4 relative to the maximum', () => {
    expect(heatLevel(0, 100)).toBe(0);
    expect(heatLevel(1, 100)).toBe(1);
    expect(heatLevel(50, 100)).toBe(2);
    expect(heatLevel(100, 100)).toBe(4);
    expect(heatLevel(10, 0)).toBe(0);
  });
});

describe('heatmapGrid', () => {
  it('arranges days in Monday-first week columns and pads the first week', () => {
    // 2026-11-04 is a Wednesday.
    const days = [day('2026-11-04', 0, 0, 10), day('2026-11-05', 0, 0, 40), day('2026-11-06', 0, 0, 0)];
    const grid = heatmapGrid(days, '2026-11-05');
    expect(grid.weeks).toHaveLength(1);
    expect(grid.weeks[0]).toHaveLength(7);
    expect(grid.weeks[0][0]).toBeNull();
    expect(grid.weeks[0][1]).toBeNull();
    expect(grid.weeks[0][2]).toMatchObject({ date: '2026-11-04', level: 1 });
    expect(grid.weeks[0][3]).toMatchObject({ date: '2026-11-05', level: 4, isToday: true });
    expect(grid.max).toBe(40);
  });
});

describe('rangeToDays', () => {
  it('maps the range control to days', () => {
    expect(rangeToDays('30')).toBe(30);
    expect(rangeToDays('90')).toBe(90);
    expect(rangeToDays('all')).toBeUndefined();
    expect(rangeToDays('nonsense')).toBe(30);
  });
});

describe('cambridgeBand', () => {
  it('names the band of an estimated scale score', () => {
    expect(cambridgeBand(100)).toBe('Por debajo de 122');
    expect(cambridgeBand(130)).toBe('Nivel A2');
    expect(cambridgeBand(150)).toBe('Nivel B1');
    expect(cambridgeBand(160)).toBe('B2, grado C');
    expect(cambridgeBand(170)).toBe('B2, grado B');
    expect(cambridgeBand(175)).toBe('B2, grado A');
    expect(cambridgeBand(185)).toBe('C1');
    expect(cambridgeBand(null)).toBe('');
  });
});

describe('scalePosition', () => {
  it('places a score on the 122 to 190 scale clamped to 0..1', () => {
    expect(scalePosition(122)).toBe(0);
    expect(scalePosition(190)).toBe(1);
    expect(scalePosition(160)).toBeCloseTo((160 - 122) / 68, 5);
    expect(scalePosition(80)).toBe(0);
    expect(scalePosition(210)).toBe(1);
  });
});

describe('sortTypes', () => {
  it('orders by the official component order and then by part', () => {
    const types = [
      { type: 'listening.p1', component: 'listening' },
      { type: 'rue.p5', component: 'reading' },
      { type: 'rue.p2', component: 'use-of-english' },
      { type: 'rue.p1', component: 'reading' },
      { type: 'speaking.p1', component: 'speaking' },
      { type: 'writing.p1', component: 'writing' },
    ];
    expect(sortTypes(types).map((t) => t.type)).toEqual(['rue.p1', 'rue.p5', 'rue.p2', 'writing.p1', 'listening.p1', 'speaking.p1']);
  });
});
