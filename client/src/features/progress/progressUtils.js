import { SKILL_ORDER } from '../../design/skills.js';
import { plural } from '../../lib/utils/plural.js';

/** Pure helpers of the Progress page: trend sentence, line chart geometry, heatmap grid, scale bands. */

const hasAnswers = (d) => d.firstMax > 0;
const ratio = (days) => {
  const max = days.reduce((n, d) => n + d.firstMax, 0);
  return max > 0 ? days.reduce((n, d) => n + d.firstScore, 0) / max : null;
};

/**
 * Compares the accuracy of the second half of the window with the first (weighted by answers).
 * @param {{ firstScore: number, firstMax: number }[]} days
 * @returns {{ kind: 'up'|'down'|'flat'|'none', points: number, title: string }}
 */
export function trendSummary(days) {
  const mid = Math.floor(days.length / 2);
  const before = ratio(days.slice(0, mid));
  const after = ratio(days.slice(mid));
  if (before == null || after == null) {
    return { kind: 'none', points: 0, title: 'Aún no hay datos suficientes para ver tu tendencia' };
  }
  const points = Math.round((after - before) * 100);
  if (points === 0) return { kind: 'flat', points: 0, title: 'Tu acierto se mantiene estable' };
  const abs = Math.abs(points);
  return { kind: points > 0 ? 'up' : 'down', points: abs, title: `Tu acierto ${points > 0 ? 'sube' : 'baja'} ${plural(abs, 'punto', 'puntos')}` };
}

const DEFAULT_PADDING = { top: 12, right: 12, bottom: 28, left: 40 };

/**
 * Geometry of the daily-accuracy line (single series). Days without answers break the line.
 * @param {{ days: { date: string, accuracy: number, firstMax: number }[], width: number, height: number, padding?: typeof DEFAULT_PADDING }} input
 */
export function lineSegments({ days, width, height, padding = DEFAULT_PADDING }) {
  const plotW = Math.max(1, width - padding.left - padding.right);
  const plotH = Math.max(1, height - padding.top - padding.bottom);
  const n = days.length;
  const points = days.map((d, i) => ({
    date: d.date,
    accuracy: d.accuracy,
    hasData: hasAnswers(d),
    x: padding.left + (n > 1 ? (plotW * i) / (n - 1) : 0),
    y: padding.top + (1 - d.accuracy) * plotH,
  }));
  const segments = [];
  let current = [];
  for (const p of points) {
    if (p.hasData) current.push(p);
    else if (current.length) {
      segments.push(current);
      current = [];
    }
  }
  if (current.length) segments.push(current);
  const yTicks = [0, 50, 100].map((value) => ({ value, y: padding.top + (1 - value / 100) * plotH }));
  return { points, segments, yTicks, baseline: padding.top + plotH, plot: { x: padding.left, w: plotW, h: plotH } };
}

/** SVG path for one segment. */
export function segmentPath(segment) {
  return segment.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
}

/** 0 for no XP, otherwise 1..4 relative to the maximum of the window. */
export function heatLevel(xp, max) {
  if (!(xp > 0) || !(max > 0)) return 0;
  return Math.max(1, Math.min(4, Math.ceil((xp / max) * 4)));
}

const weekdayIndex = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return (new Date(y, m - 1, d, 12).getDay() + 6) % 7;
};

/**
 * Calendar heatmap: columns are weeks (Monday first), rows weekdays; the first and last week are padded with null.
 * @param {{ date: string, xp: number }[]} days  contiguous, oldest first
 */
export function heatmapGrid(days, today) {
  const max = days.reduce((n, d) => Math.max(n, d.xp), 0);
  const weeks = [];
  let week = new Array(7).fill(null);
  days.forEach((d, i) => {
    const row = weekdayIndex(d.date);
    if (i > 0 && row === 0) {
      weeks.push(week);
      week = new Array(7).fill(null);
    }
    week[row] = { date: d.date, xp: d.xp, level: heatLevel(d.xp, max), isToday: d.date === today };
  });
  if (days.length) weeks.push(week);
  return { weeks, max };
}

/** Range control value to the `days` query parameter (`undefined` = whole history). */
export function rangeToDays(range) {
  if (range === 'all') return undefined;
  if (range === '90') return 90;
  return 30;
}

/** Cambridge band of an estimated scale score (ARCHITECTURE §6.10; always shown as an estimate). */
export function cambridgeBand(scale) {
  if (scale == null || Number.isNaN(scale)) return '';
  if (scale < 122) return 'Por debajo de 122';
  if (scale < 140) return 'Nivel A2';
  if (scale < 160) return 'Nivel B1';
  if (scale < 167) return 'B2, grado C';
  if (scale < 173) return 'B2, grado B';
  if (scale < 180) return 'B2, grado A';
  return 'C1';
}

export const SCALE_MIN = 122;
export const SCALE_MAX = 190;

/** Position (0..1) of a score on the 122 to 190 scale. */
export function scalePosition(scale) {
  return Math.max(0, Math.min(1, (scale - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)));
}

/** Task types in the official component order, then by part number. */
export function sortTypes(types) {
  const part = (t) => Number(/p(\d+)/.exec(t.type)?.[1] ?? 0);
  return [...types].sort((a, b) => SKILL_ORDER.indexOf(a.component) - SKILL_ORDER.indexOf(b.component) || part(a) - part(b));
}
