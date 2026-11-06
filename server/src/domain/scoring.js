// Mock exam scoring and Cambridge English Scale conversion (ARCHITECTURE §6.10). Pure.
import { COMPONENT_IDS, COMPONENT_MAX } from './components.js';

// (raw, scale) anchors per component; 122/140/160/180 are official, (0, 80) is our extrapolation.
const ANCHORS = {
  reading: [[0, 80], [10, 122], [16, 140], [24, 160], [37, 180], [42, 190]],
  'use-of-english': [[0, 80], [7, 122], [11, 140], [18, 160], [24, 180], [28, 190]],
  writing: [[0, 80], [10, 122], [16, 140], [24, 160], [34, 180], [40, 190]],
  listening: [[0, 80], [8, 122], [12, 140], [18, 160], [27, 180], [30, 190]],
  speaking: [[0, 80], [14, 122], [24, 140], [36, 160], [54, 180], [60, 190]],
};

const MIN_ANSWERS_FOR_ESTIMATE = 10;

/** Linear interpolation between anchors, rounded, inside [80, 190]. */
export function rawToScale(component, raw) {
  const points = ANCHORS[component];
  if (!points) throw new Error(`Unknown component "${component}"`);
  const value = Math.min(points.at(-1)[0], Math.max(0, raw));
  const upper = points.findIndex(([r]) => r >= value);
  if (upper <= 0) return points[0][1];
  const [r0, s0] = points[upper - 1];
  const [r1, s1] = points[upper];
  return Math.round(s0 + ((value - r0) / (r1 - r0)) * (s1 - s0));
}

/**
 * Estimated scale from the first-attempt accuracy of a component, or null with too little data
 * (10 answers for objective components, one task for Writing and Speaking).
 */
export function estimatedScale(component, accuracy, count) {
  const needed = component === 'writing' || component === 'speaking' ? 1 : MIN_ANSWERS_FOR_ESTIMATE;
  if (count < needed) return null;
  return rawToScale(component, accuracy * COMPONENT_MAX[component]);
}

/**
 * Global score: mean of the five components, only when all five have a score.
 * @param {Record<string, number|null|undefined>} scales
 */
export function overallScale(scales) {
  const available = COMPONENT_IDS.map((id) => scales[id]).filter((v) => typeof v === 'number');
  const mean = available.length ? Math.round(available.reduce((a, b) => a + b, 0) / available.length) : null;
  const complete = available.length === COMPONENT_IDS.length;
  return { overall: complete ? mean : null, partialScale: mean, partial: !complete };
}

/** Certificate grade of a global score. */
export function gradeOf(scale) {
  if (typeof scale !== 'number') return { grade: null, cefr: null };
  if (scale >= 180) return { grade: 'A', cefr: 'C1' };
  if (scale >= 173) return { grade: 'B', cefr: 'B2' };
  if (scale >= 160) return { grade: 'C', cefr: 'B2' };
  if (scale >= 140) return { grade: 'B1', cefr: 'B1' };
  return { grade: null, cefr: null };
}

export function scaleLabel(scale) {
  if (typeof scale !== 'number') return '—';
  return scale < 122 ? '< 122 (no se informa)' : String(scale);
}

/** Writing self-assessment total (0-20). */
export function writingTotal(scores) {
  return scores.content + scores.communicativeAchievement + scores.organisation + scores.language;
}

/** Speaking raw score (0-60): 2·(GV + DM + P + IC) + 4·GA. */
export function speakingRaw(scores) {
  return 2 * (scores.grammarVocabulary + scores.discourseManagement + scores.pronunciation + scores.interactiveCommunication) + 4 * scores.globalAchievement;
}
