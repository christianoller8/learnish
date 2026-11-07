// Weekly challenges (MEJORAS R20): three rule-based goals per Monday-to-Sunday week. Pure.
import { COMPONENT_LABELS } from './components.js';
import { daysBetween } from './dates.js';

export const CHALLENGE_XP = 60;
const EPOCH_MONDAY = '2024-01-01';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
/** Rounds to the nearest multiple of 10 (halves go up; 100 x 1.15 is 115, not 114.99999). */
export const roundToTen = (value) => Math.round(Math.round(value * 1e6) / 1e7) * 10;

/** Whole weeks since Monday 2024-01-01. */
export function weekIndex(weekStart) {
  return Math.floor(daysBetween(EPOCH_MONDAY, weekStart) / 7);
}

export const challengeCatalog = Object.freeze([
  'answers', 'minutes', 'component_answers', 'writing_submit', 'speaking_assess',
  'goal_days', 'vocab_reviews', 'error_reviews', 'mock_paper', 'minitest_pass',
]);

const OBJECTIVE = new Set(['reading', 'use-of-english', 'listening']);

const item = (slot, kind, target, params = {}) => ({ slot, kind, target, params, xp: CHALLENGE_XP });

/**
 * @param {{ weekStart: string, previous: { answers: number, minutes: number, goalDays: number } | null, focusComponent: string,
 *   phase: string, mocksAvailable: boolean, activeErrors: number, minitestsPending: number }} input
 * @returns {{ slot: 1|2|3, kind: string, target: number, params: object, xp: number }[]}
 */
export function buildWeekChallenges({ weekStart, previous, focusComponent, phase, mocksAvailable, activeErrors, minitestsPending }) {
  const index = weekIndex(weekStart);
  const prev = previous ?? { answers: 0, minutes: 0, goalDays: 0 };

  const volume = index % 2 === 0
    ? item(1, 'answers', clamp(roundToTen(prev.answers * 1.15), 40, 200))
    : item(1, 'minutes', clamp(roundToTen(prev.minutes * 1.1), 60, 300));

  let focus;
  if (OBJECTIVE.has(focusComponent)) focus = item(2, 'component_answers', 30, { component: focusComponent });
  else if (focusComponent === 'speaking') focus = item(2, 'speaking_assess', 1);
  else focus = item(2, 'writing_submit', 1);

  const habits = [item(3, 'goal_days', prev.goalDays >= 4 ? 5 : 4), item(3, 'vocab_reviews', 60)];
  if (activeErrors >= 10) habits.push(item(3, 'error_reviews', clamp(activeErrors, 10, 40)));
  if ((phase === 'consolidation' || phase === 'final') && mocksAvailable) habits.push(item(3, 'mock_paper', 1));
  if (minitestsPending > 0) habits.push(item(3, 'minitest_pass', 1));
  const habit = habits[((index % habits.length) + habits.length) % habits.length];

  return [volume, focus, habit];
}

const label = (component) => COMPONENT_LABELS[component] ?? component;

/** Title in Spanish, with the target filled in. */
export function challengeTitleEs(kind, target, params = {}) {
  switch (kind) {
    case 'answers': return `Responde ${target} preguntas`;
    case 'minutes': return `Estudia ${target} minutos`;
    case 'component_answers': return `Responde ${target} preguntas de ${label(params.component)}`;
    case 'writing_submit': return 'Entrega un Writing';
    case 'speaking_assess': return 'Autoevalúa una parte de Speaking';
    case 'goal_days': return `Cumple el objetivo diario ${target} días`;
    case 'vocab_reviews': return `Repasa ${target} tarjetas de vocabulario`;
    case 'error_reviews': return `Repasa ${target} errores`;
    case 'mock_paper': return 'Entrega un paper de simulacro';
    case 'minitest_pass': return 'Aprueba un mini-test de teoría';
    default: return kind;
  }
}

/** One sentence that says what counts. */
export function challengeDescriptionEs(kind, target, params = {}) {
  switch (kind) {
    case 'answers': return 'Cuentan las preguntas de práctica, repaso y simulacro de esta semana.';
    case 'minutes': return 'Suma el tiempo de estudio de la semana, de lunes a domingo.';
    case 'component_answers': return `Cuentan las preguntas de ${label(params.component)} de esta semana.`;
    case 'writing_submit': return 'Cuenta una entrega con texto, de cualquier tarea.';
    case 'speaking_assess': return 'Cuenta una autoevaluación de Speaking.';
    case 'goal_days': return 'Un día cuenta cuando cumples tu objetivo diario de XP.';
    case 'vocab_reviews': return 'Cuentan los repasos de tarjetas de vocabulario.';
    case 'error_reviews': return 'Cuentan los repasos de tarjetas de errores.';
    case 'mock_paper': return 'Cuenta entregar cualquier paper de un simulacro.';
    case 'minitest_pass': return 'Cuenta aprobar un mini-test de una ficha de teoría.';
    default: return '';
  }
}

/**
 * Progress of a challenge from the week's metrics.
 * @param {string} kind
 * @param {object} params
 * @param {{ activity: object, minutes: number, goalDays: number }} metrics
 */
export function challengeProgress(kind, params, { activity, minutes, goalDays }) {
  switch (kind) {
    case 'answers': return activity.answers;
    case 'minutes': return minutes;
    case 'component_answers': return activity.answersByComponent?.[params?.component] ?? 0;
    case 'writing_submit': return activity.writingSubmitted;
    case 'speaking_assess': return activity.speakingAssessed;
    case 'goal_days': return goalDays;
    case 'vocab_reviews': return activity.vocabReviews;
    case 'error_reviews': return activity.errorReviews;
    case 'mock_paper': return activity.mockPapers;
    case 'minitest_pass': return activity.minitestsPassed;
    default: return 0;
  }
}
