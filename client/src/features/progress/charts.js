import { SKILL_ORDER } from '../../design/skills.js';
import { dayKey, formatShortDate } from '../../lib/utils/dates.js';
import { formatDecimal } from '../../lib/utils/format.js';
import { plural } from '../../lib/utils/plural.js';
import { scalePosition } from './progressUtils.js';

/** Pure geometry and wording of the v2.1 progress charts (MEJORAS R7, R9). No React in here. */

const hasData = (p) => p.accuracy != null && p.count > 0;

const PANEL_PADDING = { top: 10, right: 10, bottom: 22, left: 34 };

/**
 * Geometry of one small-multiple panel: weekly first-attempt accuracy on a fixed 0 to 100 % axis, every panel
 * sharing the same weeks so the five lines can be compared. Weeks without answers break the line.
 * @param {{ weeks: string[], points: { week: string, accuracy: number|null, count: number }[], width: number, height: number,
 *   padding?: typeof PANEL_PADDING }} input
 */
export function panelGeometry({ weeks, points, width, height, padding = PANEL_PADDING }) {
  const plotW = Math.max(1, width - padding.left - padding.right);
  const plotH = Math.max(1, height - padding.top - padding.bottom);
  const byWeek = new Map(points.map((p) => [p.week, p]));
  const n = weeks.length;
  const placed = weeks.map((week, i) => {
    const p = byWeek.get(week) ?? { week, accuracy: null, count: 0 };
    return {
      week,
      accuracy: p.accuracy,
      count: p.count,
      hasData: hasData(p),
      x: padding.left + (n > 1 ? (plotW * i) / (n - 1) : plotW / 2),
      y: padding.top + (1 - (p.accuracy ?? 0)) * plotH,
    };
  });
  const segments = [];
  let current = [];
  for (const p of placed) {
    if (p.hasData) current.push(p);
    else if (current.length) {
      segments.push(current);
      current = [];
    }
  }
  if (current.length) segments.push(current);
  return {
    points: placed,
    segments,
    hasData: placed.some((p) => p.hasData),
    yTicks: [0, 50, 100].map((value) => ({ value, y: padding.top + (1 - value / 100) * plotH })),
    baseline: padding.top + plotH,
    plot: { x: padding.left, w: plotW, h: plotH },
  };
}

/**
 * Change between the first and the last week with answers, in percentage points.
 * @param {{ accuracy: number|null, count: number }[]} points
 * @returns {{ kind: 'up'|'down'|'flat'|'none', points: number }}
 */
export function panelTrend(points) {
  const withData = points.filter(hasData);
  if (withData.length < 2) return { kind: 'none', points: 0 };
  const diff = Math.round((withData[withData.length - 1].accuracy - withData[0].accuracy) * 100);
  if (diff === 0) return { kind: 'flat', points: 0 };
  return { kind: diff > 0 ? 'up' : 'down', points: Math.abs(diff) };
}

/** "2 nov" for a week start. */
export const weekLabel = (week) => formatShortDate(week).replace(/^\p{L}+,\s/u, '');

export const STRIP_HEIGHT = { correct: 18, partial: 12, wrong: 12 };

/**
 * One bar per first-attempt answer. The height carries the result so it never depends on the colour alone.
 * @param {{ attemptId: number, isCorrect: boolean, partial: boolean }[]} items  chronological
 */
export function answerStripBars(items) {
  return items.map((item) => {
    const kind = item.partial ? 'partial' : item.isCorrect ? 'correct' : 'wrong';
    return { id: item.attemptId, kind, height: STRIP_HEIGHT[kind], item };
  });
}

const KIND_LABEL = { correct: 'Correcta', partial: 'Parcial', wrong: 'Incorrecta' };

/** "Pregunta 5 de The night shift, 3 nov. Correcta." */
export function answerStripTooltip(item) {
  const kind = item.partial ? 'partial' : item.isCorrect ? 'correct' : 'wrong';
  const day = formatShortDate(dayKey(new Date(item.answeredAt))).replace(/^\p{L}+,\s/u, '');
  const where = item.taskTitle ? ` de ${item.taskTitle}` : '';
  return `Pregunta ${item.n}${where}, ${day}. ${KIND_LABEL[kind]}.`;
}

export const MOCK_AXIS = {
  min: 80,
  max: 190,
  refs: [
    { value: 140, label: 'B1' },
    { value: 160, label: 'B2' },
    { value: 173, label: 'B2 grado B' },
    { value: 180, label: 'C1' },
  ],
};

const MOCK_PADDING = { top: 14, right: 16, bottom: 30, left: 44 };

/**
 * Points of the mock-exam trend chart, oldest first. A mock without an overall score but with a partial one
 * (at least three components) is drawn hollow; one with neither is left out.
 * @param {{ sessionId: number, examId: string, examTitle?: string, finishedAt: number, overall: number|null, partialScale?: number|null,
 *   components?: Record<string, { scale?: number|null }> }[]} mocks
 * @param {{ width?: number, height?: number, padding?: typeof MOCK_PADDING }} [size]
 */
export function mockTrendPoints(mocks, { width = 640, height = 240, padding = MOCK_PADDING } = {}) {
  const plotW = Math.max(1, width - padding.left - padding.right);
  const plotH = Math.max(1, height - padding.top - padding.bottom);
  const yOf = (value) => padding.top + (1 - (value - MOCK_AXIS.min) / (MOCK_AXIS.max - MOCK_AXIS.min)) * plotH;
  const usable = [...mocks]
    .sort((a, b) => a.finishedAt - b.finishedAt)
    .filter((m) => m.overall != null || m.partialScale != null);
  return usable.map((m, i) => {
    const components = {};
    for (const id of SKILL_ORDER) {
      const scale = m.components?.[id]?.scale;
      if (scale != null) components[id] = scale;
    }
    const value = m.overall ?? m.partialScale;
    return {
      sessionId: m.sessionId,
      examId: m.examId,
      examTitle: m.examTitle ?? m.examId,
      finishedAt: m.finishedAt,
      value,
      partial: m.overall == null,
      grade: m.grade ?? null,
      components,
      x: padding.left + (usable.length > 1 ? (plotW * i) / (usable.length - 1) : plotW / 2),
      y: yOf(value),
      componentYs: Object.fromEntries(Object.entries(components).map(([id, scale]) => [id, yOf(scale)])),
    };
  });
}

/** Axis ticks and reference lines for the mock chart, computed with the same padding as the points. */
export function mockAxisLines({ height = 240, padding = MOCK_PADDING } = {}) {
  const plotH = Math.max(1, height - padding.top - padding.bottom);
  const yOf = (value) => padding.top + (1 - (value - MOCK_AXIS.min) / (MOCK_AXIS.max - MOCK_AXIS.min)) * plotH;
  return { refs: MOCK_AXIS.refs.map((r) => ({ ...r, y: yOf(r.value) })), baseline: yOf(MOCK_AXIS.min), top: yOf(MOCK_AXIS.max) };
}

/** Title of the mock chart: the conclusion, as DESIGN.md §8.8 asks. */
export function mockTrendTitle(points) {
  if (points.length < 2) return 'Haz otro simulacro para ver tu tendencia';
  const diff = points[points.length - 1].value - points[0].value;
  if (diff === 0) return 'Tu nota estimada se mantiene desde el primer simulacro';
  return `Tu nota estimada ${diff > 0 ? 'sube' : 'baja'} ${plural(Math.abs(diff), 'punto', 'puntos')} desde el primer simulacro`;
}

/** Name of the chosen target scale. */
export function targetLabel(target) {
  if (target === 173) return 'B2 grado B';
  if (target === 180) return 'C1';
  return 'B2';
}

const STATUS = {
  'on-track': { label: 'Vas bien', icon: 'check', tone: 'good' },
  close: { label: 'Estás cerca', icon: 'target', tone: 'warn' },
  behind: { label: 'Te falta', icon: 'trend-up', tone: 'bad' },
  'insufficient-data': { label: 'Aún sin datos', icon: 'chart', tone: 'neutral' },
};

const SOURCE = {
  mixed: 'Basada en tu último simulacro y en tu práctica de los últimos 30 días',
  mock: 'Basada en tu último simulacro',
  practice: 'Basada en tu práctica de los últimos 30 días',
};

function trendText(perWeek) {
  if (perWeek == null) return null;
  if (perWeek === 0) return 'Estable';
  const abs = Math.abs(perWeek);
  return `${perWeek > 0 ? '+' : '-'}${formatDecimal(abs)} ${abs === 1 ? 'punto' : 'puntos'} por semana`;
}

/**
 * Everything the readiness card shows, computed from the server's `Readiness` (the server owns the rules).
 * @param {import('../../lib/api/types.js').Readiness} r
 */
export function readinessView(r) {
  const meta = STATUS[r.status] ?? STATUS['insufficient-data'];
  const marker = (value) => (value == null ? null : { value, position: scalePosition(value) });
  return {
    ...meta,
    status: r.status,
    target: marker(r.target),
    estimate: marker(r.estimate),
    projected: marker(r.projectedAtExam),
    trendText: trendText(r.trendPerWeek),
    sourceText: SOURCE[r.estimateSource] ?? null,
    projectionText: r.projectedAtExam != null ? `A este ritmo, ${r.projectedAtExam} el día del examen` : null,
    components: [...(r.components ?? [])].filter((c) => c.estimatedScale != null && c.gap != null).sort((a, b) => b.gap - a.gap),
  };
}

/** Compact line for Inicio: "¿Llegas al B2?" and "Estás cerca: 156 de 160". */
export function readinessChip(r) {
  const title = `¿Llegas al ${targetLabel(r.target)}?`;
  const both = `${r.estimate} de ${r.target}`;
  if (r.status === 'on-track') return { title, text: `Vas bien: ${both}` };
  if (r.status === 'close') return { title, text: `Estás cerca: ${both}` };
  if (r.status === 'behind') return { title, text: `Te ${r.gap === 1 ? 'falta' : 'faltan'} ${plural(r.gap, 'punto', 'puntos')}: ${both}` };
  return { title, text: 'Aún sin datos suficientes' };
}
