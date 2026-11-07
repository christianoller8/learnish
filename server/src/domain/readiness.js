// "¿Llegas al B2?": estimate, trend, projection and status against the target scale (MEJORAS R9). Pure.
import { COMPONENT_IDS, COMPONENT_LABELS } from './components.js';
import { daysBetween } from './dates.js';

const MIN_COMPONENTS = 3;
const MOCK_WINDOW_DAYS = 60;
const SLOPE_WINDOW_DAYS = 120;
const MOCK_WEIGHT = 0.6;
const PRACTICE_WINDOW_DAYS = 30;
const MAX_PROJECTION_WEEKS = 12;
const MARGIN = 5;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round1 = (value) => Math.round(value * 10) / 10;

/** Slope of the least squares line through `[x, y]` points, or null without two distinct x. */
export function leastSquaresSlope(points) {
  if (points.length < 2) return null;
  const n = points.length;
  const meanX = points.reduce((total, [x]) => total + x, 0) / n;
  const meanY = points.reduce((total, [, y]) => total + y, 0) / n;
  const denominator = points.reduce((total, [x]) => total + (x - meanX) ** 2, 0);
  if (denominator === 0) return null;
  return points.reduce((total, [x, y]) => total + (x - meanX) * (y - meanY), 0) / denominator;
}

/** Rounded mean of the scales of the components with data; needs 3 of them. */
function practiceEstimateOf(practice) {
  const scales = COMPONENT_IDS.map((id) => practice[id]?.scale).filter((scale) => typeof scale === 'number');
  if (scales.length < MIN_COMPONENTS) return null;
  return Math.round(scales.reduce((a, b) => a + b, 0) / scales.length);
}

const mockValue = (mock) => mock.overall ?? (mock.componentCount >= MIN_COMPONENTS ? mock.partialScale : null);

function messageFor({ status, estimate, target, projectedAtExam, weakest }) {
  switch (status) {
    case 'on-track':
      return `Vas bien: tu estimación (${estimate}) supera tu objetivo (${target}).`;
    case 'close':
      return `Estás cerca: ${estimate} de ${target}.${projectedAtExam === null ? '' : ` A este ritmo llegarías a ${projectedAtExam} el día del examen.`}`;
    case 'behind':
      return `Te faltan ${target - estimate} puntos: ${estimate} de ${target}.${weakest ? ` Refuerza ${COMPONENT_LABELS[weakest]}.` : ''}`;
    default:
      return 'Aún no hay datos suficientes. Haz un simulacro o practica al menos tres componentes.';
  }
}

/**
 * @param {{
 *   today: string,
 *   target: 160|173|180,
 *   examDate: string | null,
 *   practice: Record<string, { scale: number | null }>,
 *   practicePrev: Record<string, { scale: number | null }>,
 *   mocks: { day: string, overall: number | null, partialScale: number | null, componentCount: number }[],
 * }} input
 * `practice` covers the last 30 days and `practicePrev` days 31 to 60.
 */
export function computeReadiness({ today, target, examDate, practice, practicePrev, mocks }) {
  const practiceEstimate = practiceEstimateOf(practice);
  const practicePrevEstimate = practiceEstimateOf(practicePrev);

  const finished = mocks.filter((m) => m.day <= today).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  const latest = finished.at(-1);
  const mockEstimate = latest && daysBetween(latest.day, today) <= MOCK_WINDOW_DAYS ? mockValue(latest) : null;

  let estimate = null;
  let estimateSource = null;
  if (mockEstimate !== null && practiceEstimate !== null) {
    estimate = Math.round(MOCK_WEIGHT * mockEstimate + (1 - MOCK_WEIGHT) * practiceEstimate);
    estimateSource = 'mixed';
  } else if (mockEstimate !== null) {
    estimate = mockEstimate;
    estimateSource = 'mock';
  } else if (practiceEstimate !== null) {
    estimate = practiceEstimate;
    estimateSource = 'practice';
  }

  let trendPerWeek = null;
  if (practiceEstimate !== null && practicePrevEstimate !== null) {
    trendPerWeek = round1((practiceEstimate - practicePrevEstimate) / (PRACTICE_WINDOW_DAYS / 7));
  } else {
    const recent = finished.filter((m) => m.overall !== null && daysBetween(m.day, today) <= SLOPE_WINDOW_DAYS);
    if (recent.length >= 2) {
      const origin = recent[0].day;
      const slope = leastSquaresSlope(recent.map((m) => [daysBetween(origin, m.day) / 7, m.overall]));
      trendPerWeek = slope === null ? null : round1(slope);
    }
  }

  const daysToExamRaw = examDate ? daysBetween(today, examDate) : null;
  const daysToExam = daysToExamRaw !== null && daysToExamRaw > 0 ? daysToExamRaw : null;
  const projectedAtExam = estimate !== null && daysToExam !== null
    ? clamp(Math.round(estimate + (trendPerWeek ?? 0) * Math.min(daysToExam / 7, MAX_PROJECTION_WEEKS) * 0.5), 80, 190)
    : null;

  let status;
  if (estimate === null) status = 'insufficient-data';
  else if (estimate >= target + MARGIN) status = 'on-track';
  else if (estimate >= target - MARGIN || (projectedAtExam !== null && projectedAtExam >= target)) status = 'close';
  else status = 'behind';

  const components = COMPONENT_IDS
    .filter((id) => typeof practice[id]?.scale === 'number')
    .map((id) => ({ id, estimatedScale: practice[id].scale, gap: target - practice[id].scale }));
  const weakest = components.length
    ? components.reduce((worst, c) => (c.gap > worst.gap ? c : worst)).id
    : null;

  return {
    status,
    target,
    estimate,
    estimateSource,
    practiceEstimate,
    mockEstimate,
    trendPerWeek,
    projectedAtExam,
    daysToExam,
    examDate: examDate ?? null,
    gap: estimate === null ? null : target - estimate,
    components,
    weakest,
    messageEs: messageFor({ status, estimate, target, projectedAtExam, weakest }),
  };
}
