import { describe, expect, it } from 'vitest';
import {
  MOCK_AXIS,
  answerStripBars,
  answerStripTooltip,
  mockTrendPoints,
  mockTrendTitle,
  panelGeometry,
  panelTrend,
  readinessChip,
  readinessView,
  targetLabel,
} from './charts.js';

describe('panelGeometry', () => {
  const weeks = ['2026-10-12', '2026-10-19', '2026-10-26'];
  const pt = (week, accuracy, count = 5) => ({ week, accuracy, count });

  it('places every week on a shared x axis and maps accuracy on a fixed 0 to 100 % scale', () => {
    const geo = panelGeometry({ weeks, points: [pt(weeks[0], 0), pt(weeks[1], 0.5), pt(weeks[2], 1)], width: 200, height: 100, padding: { top: 10, right: 10, bottom: 10, left: 10 } });
    expect(geo.points.map((p) => p.x)).toEqual([10, 100, 190]);
    expect(geo.points.map((p) => p.y)).toEqual([90, 50, 10]);
    expect(geo.yTicks.map((t) => t.value)).toEqual([0, 50, 100]);
    expect(geo.segments).toHaveLength(1);
    expect(geo.hasData).toBe(true);
  });

  it('breaks the line on weeks without data and keeps a single point as its own segment', () => {
    const geo = panelGeometry({ weeks, points: [pt(weeks[0], 0.4), pt(weeks[1], null, 0), pt(weeks[2], 0.8)], width: 200, height: 100 });
    expect(geo.segments.map((s) => s.length)).toEqual([1, 1]);
    expect(geo.points[1].hasData).toBe(false);
  });

  it('treats a week with zero answers as a gap even if an accuracy comes with it', () => {
    const geo = panelGeometry({ weeks, points: [pt(weeks[0], 0.4, 0), pt(weeks[1], 0.5), pt(weeks[2], null, 0)], width: 200, height: 100 });
    expect(geo.points.map((p) => p.hasData)).toEqual([false, true, false]);
  });

  it('reports a panel without data', () => {
    const geo = panelGeometry({ weeks, points: weeks.map((w) => pt(w, null, 0)), width: 200, height: 100 });
    expect(geo.hasData).toBe(false);
    expect(geo.segments).toEqual([]);
  });

  it('centres a single week', () => {
    const geo = panelGeometry({ weeks: [weeks[0]], points: [pt(weeks[0], 0.5)], width: 200, height: 100, padding: { top: 0, right: 10, bottom: 0, left: 10 } });
    expect(geo.points[0].x).toBe(100);
  });
});

describe('panelTrend', () => {
  const weeks = ['a', 'b', 'c', 'd'];
  const pt = (week, accuracy, count = 4) => ({ week, accuracy, count });
  it('compares the last week with data against the first', () => {
    expect(panelTrend([pt('a', 0.5), pt('b', null, 0), pt('c', 0.56)])).toEqual({ kind: 'up', points: 6 });
    expect(panelTrend([pt('a', 0.7), pt('b', 0.6)])).toEqual({ kind: 'down', points: 10 });
    expect(panelTrend([pt('a', 0.7), pt('b', 0.7)])).toEqual({ kind: 'flat', points: 0 });
  });
  it('needs two weeks with data', () => {
    expect(panelTrend([pt('a', 0.5)])).toEqual({ kind: 'none', points: 0 });
    expect(panelTrend(weeks.map((w) => pt(w, null, 0)))).toEqual({ kind: 'none', points: 0 });
  });
});

describe('answerStripBars', () => {
  const item = (over) => ({ attemptId: 1, questionId: 'q', taskId: 't', taskTitle: 'The night shift', n: 5, component: 'reading', isCorrect: true, partial: false, answeredAt: Date.UTC(2026, 10, 3, 12), ...over });
  it('encodes the result in the height as well as in the colour', () => {
    const bars = answerStripBars([item({}), item({ isCorrect: false }), item({ isCorrect: false, partial: true })]);
    expect(bars.map((b) => [b.kind, b.height])).toEqual([
      ['correct', 18],
      ['wrong', 12],
      ['partial', 12],
    ]);
  });
  it('keeps the chronological order it is given', () => {
    const bars = answerStripBars([item({ attemptId: 3 }), item({ attemptId: 1 })]);
    expect(bars.map((b) => b.id)).toEqual([3, 1]);
  });
});

describe('answerStripTooltip', () => {
  const base = { n: 5, taskTitle: 'The night shift', answeredAt: new Date(2026, 10, 3, 12).getTime(), isCorrect: true, partial: false };
  it('names the question, the task and the day', () => {
    expect(answerStripTooltip(base)).toBe('Pregunta 5 de The night shift, 3 nov. Correcta.');
  });
  it('says when the answer was wrong or partial', () => {
    expect(answerStripTooltip({ ...base, isCorrect: false })).toBe('Pregunta 5 de The night shift, 3 nov. Incorrecta.');
    expect(answerStripTooltip({ ...base, isCorrect: false, partial: true })).toBe('Pregunta 5 de The night shift, 3 nov. Parcial.');
  });
  it('survives a missing task title', () => {
    expect(answerStripTooltip({ ...base, taskTitle: null })).toBe('Pregunta 5, 3 nov. Correcta.');
  });
});

describe('mockTrendPoints', () => {
  const mock = (id, finishedAt, overall, partialScale = null, components = {}) => ({ sessionId: id, examId: `mock-${id}`, examTitle: `Mock ${id}`, finishedAt, overall, partialScale, grade: null, components });
  it('orders by finish date and falls back to the partial scale with a hollow flag', () => {
    const points = mockTrendPoints([mock(2, 2000, 168), mock(1, 1000, null, 150), mock(3, 3000, null, null)]);
    expect(points.map((p) => [p.sessionId, p.value, p.partial])).toEqual([
      [1, 150, true],
      [2, 168, false],
    ]);
  });
  it('maps every point to the 80 to 190 axis', () => {
    const points = mockTrendPoints([mock(1, 1000, 80), mock(2, 2000, 190)], { width: 300, height: 220, padding: { top: 10, right: 10, bottom: 20, left: 10 } });
    expect(points.map((p) => p.y)).toEqual([200, 10]);
    expect(points.map((p) => p.x)).toEqual([10, 290]);
  });
  it('extracts the scale of each component for the per-component view', () => {
    const [p] = mockTrendPoints([mock(1, 1000, 160, null, { reading: { raw: 20, max: 30, scale: 170 }, speaking: { raw: 1, max: 2, scale: null } })]);
    expect(p.components).toEqual({ reading: 170 });
  });
  it('exposes the reference lines of the scale', () => {
    expect(MOCK_AXIS.refs.map((r) => [r.value, r.label])).toEqual([
      [140, 'B1'],
      [160, 'B2'],
      [173, 'B2 grado B'],
      [180, 'C1'],
    ]);
    expect([MOCK_AXIS.min, MOCK_AXIS.max]).toEqual([80, 190]);
  });
});

describe('mockTrendTitle', () => {
  const pts = (...values) => values.map((value, i) => ({ value, sessionId: i }));
  it('states the difference between the last and the first mock', () => {
    expect(mockTrendTitle(pts(150, 156))).toBe('Tu nota estimada sube 6 puntos desde el primer simulacro');
    expect(mockTrendTitle(pts(160, 159))).toBe('Tu nota estimada baja 1 punto desde el primer simulacro');
    expect(mockTrendTitle(pts(160, 158, 160))).toBe('Tu nota estimada se mantiene desde el primer simulacro');
  });
  it('invites to do another mock with one', () => {
    expect(mockTrendTitle(pts(160))).toBe('Haz otro simulacro para ver tu tendencia');
    expect(mockTrendTitle([])).toBe('Haz otro simulacro para ver tu tendencia');
  });
});

describe('targetLabel', () => {
  it('names the three targets', () => {
    expect(targetLabel(160)).toBe('B2');
    expect(targetLabel(173)).toBe('B2 grado B');
    expect(targetLabel(180)).toBe('C1');
    expect(targetLabel(null)).toBe('B2');
  });
});

describe('readinessView', () => {
  const base = { status: 'close', target: 160, estimate: 156, estimateSource: 'mixed', practiceEstimate: 154, mockEstimate: 158, trendPerWeek: 1.5, projectedAtExam: 161, daysToExam: 70, examDate: '2027-01-15', gap: 4, components: [], weakest: 'use-of-english', messageEs: 'Estás cerca: 156 de 160.' };

  it('describes each status with a label, an icon and a tone that never rely on colour alone', () => {
    expect(readinessView({ ...base, status: 'on-track', estimate: 168, gap: -8 })).toMatchObject({ label: 'Vas bien', icon: 'check', tone: 'good' });
    expect(readinessView(base)).toMatchObject({ label: 'Estás cerca', icon: 'target', tone: 'warn' });
    expect(readinessView({ ...base, status: 'behind', estimate: 150, gap: 10 })).toMatchObject({ label: 'Te falta', icon: 'trend-up', tone: 'bad' });
    expect(readinessView({ ...base, status: 'insufficient-data', estimate: null })).toMatchObject({ label: 'Aún sin datos', tone: 'neutral' });
  });

  it('formats the weekly trend with Spanish decimals and a sign', () => {
    expect(readinessView(base).trendText).toBe('+1,5 puntos por semana');
    expect(readinessView({ ...base, trendPerWeek: -0.6 }).trendText).toBe('-0,6 puntos por semana');
    expect(readinessView({ ...base, trendPerWeek: 0 }).trendText).toBe('Estable');
    expect(readinessView({ ...base, trendPerWeek: null }).trendText).toBeNull();
  });

  it('explains where the estimate comes from', () => {
    expect(readinessView(base).sourceText).toBe('Basada en tu último simulacro y en tu práctica de los últimos 30 días');
    expect(readinessView({ ...base, estimateSource: 'mock' }).sourceText).toBe('Basada en tu último simulacro');
    expect(readinessView({ ...base, estimateSource: 'practice' }).sourceText).toBe('Basada en tu práctica de los últimos 30 días');
    expect(readinessView({ ...base, estimateSource: null }).sourceText).toBeNull();
  });

  it('places the estimate, the target and the projection on the 122 to 190 scale', () => {
    const view = readinessView(base);
    expect(view.target.position).toBeCloseTo((160 - 122) / 68, 5);
    expect(view.estimate.position).toBeCloseTo((156 - 122) / 68, 5);
    expect(view.projected.position).toBeCloseTo((161 - 122) / 68, 5);
    expect(readinessView({ ...base, estimate: null }).estimate).toBeNull();
    expect(readinessView({ ...base, projectedAtExam: null }).projected).toBeNull();
  });

  it('writes the exam projection only when there is one', () => {
    expect(readinessView(base).projectionText).toBe('A este ritmo, 161 el día del examen');
    expect(readinessView({ ...base, projectedAtExam: null }).projectionText).toBeNull();
  });

  it('orders components by their gap to the target, weakest first, ignoring the ones without data', () => {
    const view = readinessView({ ...base, components: [{ id: 'reading', estimatedScale: 165, gap: -5 }, { id: 'writing', estimatedScale: null, gap: null }, { id: 'use-of-english', estimatedScale: 150, gap: 10 }] });
    expect(view.components.map((c) => c.id)).toEqual(['use-of-english', 'reading']);
  });
});

describe('readinessChip', () => {
  const r = (over) => ({ status: 'close', target: 160, estimate: 156, gap: 4, ...over });
  it('summarises the status in one line with the target', () => {
    expect(readinessChip(r({}))).toEqual({ title: '¿Llegas al B2?', text: 'Estás cerca: 156 de 160' });
    expect(readinessChip(r({ status: 'on-track', estimate: 168 }))).toEqual({ title: '¿Llegas al B2?', text: 'Vas bien: 168 de 160' });
    expect(readinessChip(r({ status: 'behind', estimate: 150, gap: 10 }))).toEqual({ title: '¿Llegas al B2?', text: 'Te faltan 10 puntos: 150 de 160' });
    expect(readinessChip(r({ status: 'insufficient-data', estimate: null }))).toEqual({ title: '¿Llegas al B2?', text: 'Aún sin datos suficientes' });
  });
  it('follows the chosen target', () => {
    expect(readinessChip(r({ target: 173 })).title).toBe('¿Llegas al B2 grado B?');
    expect(readinessChip(r({ target: 180 })).title).toBe('¿Llegas al C1?');
  });
});
