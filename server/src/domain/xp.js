// XP table (ARCHITECTURE §6.4). Pure: it only says how much and why, never writes anything.

export const GOAL_BONUS_XP = 15;

const LABELS = {
  question_first: 'Pregunta respondida',
  question_review: 'Pregunta de repaso',
  task_complete: 'Tarea terminada',
  minitest_pass: 'Mini-test aprobado',
  theory_read: 'Ficha de teoría leída',
  writing_submit: 'Writing entregado',
  writing_in_range: 'Writing dentro del rango de palabras',
  writing_self_assess: 'Autoevaluación de Writing',
  speaking_assess: 'Autoevaluación de Speaking',
  flashcard_review: 'Tarjeta de vocabulario',
  mock_paper: 'Paper de simulacro entregado',
  mock_complete: 'Simulacro completo',
  daily_goal: 'Objetivo diario cumplido',
  badge: 'Insignia desbloqueada',
  answer_accepted: 'Respuesta aceptada',
  legacy_import: 'Progreso importado de la versión anterior',
  ai_practice: 'Pregunta de un ejercicio generado por IA',
  weekly_challenge: 'Reto semanal superado',
};

export const XP_SOURCES = Object.keys(LABELS);

export function labelEs(source) {
  return LABELS[source] ?? source;
}

export function xpItem(source, amount) {
  return { source, amount, labelEs: labelEs(source) };
}

function questionXp({ isFirstAttempt, score, maxScore }) {
  if (isFirstAttempt) {
    const amount = score >= maxScore ? 10 : score > 0 ? 6 : 2;
    return { source: 'question_first', amount };
  }
  return { source: 'question_review', amount: score >= maxScore ? 4 : 1 };
}

const RULES = {
  question: questionXp,
  task_complete: ({ first }) => ({ source: 'task_complete', amount: first ? 5 : 2 }),
  minitest_pass: () => ({ source: 'minitest_pass', amount: 15 }),
  theory_read: () => ({ source: 'theory_read', amount: 5 }),
  writing_submit: ({ first }) => ({ source: 'writing_submit', amount: first ? 40 : 15 }),
  writing_in_range: ({ wordCount }) => ({ source: 'writing_in_range', amount: wordCount >= 140 && wordCount <= 190 ? 10 : 0 }),
  writing_self_assess: () => ({ source: 'writing_self_assess', amount: 10 }),
  speaking_assess: ({ first }) => ({ source: 'speaking_assess', amount: first ? 25 : 10 }),
  flashcard_review: () => ({ source: 'flashcard_review', amount: 2 }),
  mock_paper: ({ firstSession }) => ({ source: 'mock_paper', amount: firstSession ? 50 : 20 }),
  mock_complete: () => ({ source: 'mock_complete', amount: 100 }),
  daily_goal: () => ({ source: 'daily_goal', amount: GOAL_BONUS_XP }),
  legacy_import: ({ days }) => ({ source: 'legacy_import', amount: Math.min(1000, 10 * days) }),
  // Generated exercises have keys nobody reviewed, so they pay as review: 4 for a full score, 1 otherwise (R18).
  ai_practice: ({ score, maxScore }) => ({ source: 'ai_practice', amount: score >= maxScore ? 4 : 1 }),
  weekly_challenge: ({ xp }) => ({ source: 'weekly_challenge', amount: xp }),
};

/**
 * XP of an action.
 * @param {keyof typeof RULES} kind
 * @param {object} [params]
 * @returns {{ source: string, amount: number }}
 */
export function xpFor(kind, params = {}) {
  const rule = RULES[kind];
  if (!rule) throw new Error(`Unknown XP kind "${kind}"`);
  return rule(params);
}

/** XP owed when the user accepts an answer: the gap up to the full-score amount. */
export function xpForAcceptance({ isFirstAttempt, score, maxScore }) {
  const before = questionXp({ isFirstAttempt, score, maxScore }).amount;
  const after = questionXp({ isFirstAttempt, score: maxScore, maxScore }).amount;
  return after - before;
}

/** Idempotency key: `idempotencyKey('attempt', 12)` -> 'attempt:12'. */
export function idempotencyKey(prefix, ...parts) {
  return [prefix, ...parts].join(':');
}
