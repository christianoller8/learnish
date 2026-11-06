/**
 * Pure state of a vocabulary card session (ARCHITECTURE §6.8, DESIGN.md §7.4 Flashcard / GradeButtons).
 * The server decides scheduling and XP; this module only tracks the queue, the flip and the results,
 * and previews the due label of each grade.
 */

export const VOCAB_INTERVALS = [1, 3, 7, 14, 30, 60];

/** Grades in button order; keys 1 to 4. */
export const GRADES = [
  { value: 'again', label: 'Otra vez', key: '1' },
  { value: 'hard', label: 'Difícil', key: '2' },
  { value: 'good', label: 'Bien', key: '3' },
  { value: 'easy', label: 'Fácil', key: '4' },
];

const interval = (box) => VOCAB_INTERVALS[Math.min(Math.max(box, 1), 6) - 1];

/**
 * Days until the next review for a grade. `srs` is null for a new card.
 * @param {'again'|'hard'|'good'|'easy'} grade
 * @param {{ box: number }|null} srs
 */
export function gradeDays(grade, srs) {
  if (grade === 'again') return 0;
  if (!srs) return { hard: 1, good: 3, easy: 7 }[grade];
  const box = srs.box;
  if (grade === 'hard') return Math.max(1, Math.floor(interval(box) / 2));
  if (grade === 'good') return interval(Math.min(box + 1, 6));
  return interval(Math.min(box + 2, 6));
}

/** "hoy", "mañana", "en 3 días". */
export function dueLabel(days) {
  if (days <= 0) return 'hoy';
  if (days === 1) return 'mañana';
  return `en ${days} días`;
}

/** @param {{ card: object, srs: object|null, isNew: boolean }[]} queue */
export function initialState(queue) {
  return { queue, index: 0, flipped: false, requeued: [], results: [], xp: 0, done: queue.length === 0 };
}

/**
 * Actions: `flip`; `grade` ({ grade, requeue, xp }) only after the card was flipped. An "again" card the server
 * asks to requeue goes to the end of the queue once per session.
 */
export function sessionReducer(state, action) {
  if (state.done) return state;
  if (action.type === 'flip') return { ...state, flipped: !state.flipped };
  if (action.type === 'grade') {
    if (!state.flipped) return state;
    const current = state.queue[state.index];
    const id = current.card.id;
    const requeue = Boolean(action.requeue) && !state.requeued.includes(id);
    const queue = requeue ? [...state.queue, current] : state.queue;
    const index = state.index + 1;
    return {
      ...state,
      queue,
      index,
      flipped: false,
      requeued: requeue ? [...state.requeued, id] : state.requeued,
      results: [...state.results, { cardId: id, grade: action.grade }],
      xp: state.xp + (action.xp || 0),
      done: index >= queue.length,
    };
  }
  return state;
}

/** Counts for the final summary. `struggled` = cards that were answered "again" at least once. */
export function summarize({ results, xp }) {
  const byGrade = { again: 0, hard: 0, good: 0, easy: 0 };
  for (const r of results) byGrade[r.grade] += 1;
  return {
    total: results.length,
    unique: new Set(results.map((r) => r.cardId)).size,
    byGrade,
    struggled: [...new Set(results.filter((r) => r.grade === 'again').map((r) => r.cardId))],
    xp,
  };
}
