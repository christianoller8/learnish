/**
 * Score history of one Writing task (R6): pure helpers that turn the submission list
 * (`GET /api/writing/submissions?taskId=`, no text) into chart points.
 */

/**
 * @typedef {object} HistoryPoint
 * @property {number} id  submission id
 * @property {number} submittedAt
 * @property {number|null} self  self-assessment total (0-20)
 * @property {number|null} ai  sum of the four AI scores (0-20), only when the feedback is done
 * @property {number} wordCount
 */

/** Sum of the four AI criteria, or null when the feedback is not done or its scores are not numbers. */
function aiTotal(ai) {
  if (ai?.status !== 'done') return null;
  const entries = Object.values(ai.feedback?.scores ?? {});
  if (entries.length === 0 || !entries.every((entry) => Number.isFinite(entry?.score))) return null;
  return entries.reduce((sum, entry) => sum + entry.score, 0);
}

/**
 * Submitted texts as points, oldest first. Drafts and empty texts are left out.
 * @param {any[] | undefined} items
 * @returns {HistoryPoint[]}
 */
export function writingHistoryPoints(items) {
  return (items ?? [])
    .filter((item) => item.status === 'submitted' && item.wordCount > 0)
    .map((item) => ({
      id: item.id,
      submittedAt: item.submittedAt ?? item.updatedAt ?? 0,
      self: Number.isFinite(item.selfTotal) ? item.selfTotal : null,
      ai: aiTotal(item.ai),
      wordCount: item.wordCount,
    }))
    .sort((a, b) => a.submittedAt - b.submittedAt || a.id - b.id);
}

/**
 * Last value minus first value of a source, or null with fewer than two values.
 * @param {HistoryPoint[]} points
 * @param {'self'|'ai'} source
 */
export function historyDelta(points, source) {
  const values = points.map((p) => p[source]).filter((v) => v != null);
  return values.length < 2 ? null : values.at(-1) - values[0];
}

const signed = (n) => (n > 0 ? `+${n}` : String(n));

/**
 * One sentence about the trend, also used as the chart's accessible name.
 * @param {HistoryPoint[]} points
 */
export function historySummary(points) {
  if (points.length === 0) return '';
  const parts = [];
  for (const [source, label] of [['self', 'Autoevaluación'], ['ai', 'Nota de la IA']]) {
    const values = points.map((p) => p[source]).filter((v) => v != null);
    const delta = historyDelta(points, source);
    if (delta != null) parts.push(`${label}: de ${values[0]} a ${values.at(-1)} en ${values.length} entregas (${signed(delta)} desde la primera).`);
  }
  return parts.length ? parts.join(' ') : 'Entrega otra versión para ver tu evolución.';
}
