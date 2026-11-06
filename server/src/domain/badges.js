// Badges (ARCHITECTURE §6.6). The criteria read a BadgeStats snapshot.

/**
 * @typedef {{ firstAttempts: number, last10AllCorrect: boolean, kwtFull: number, wordFormationCorrect: number,
 *   perfectTaskEvent: boolean, streakCurrent: number, goalMetDays: number, writingSubmitted: number,
 *   genresSubmitted: number, listeningPartsCompleted: number, recordings: number, speakingPartsAssessed: number,
 *   vocabReviews: number, errorCardsRetired: number, minitestsPassed: number, mocksCompleted: number,
 *   bestMockOverall: number|null, level: number }} BadgeStats
 */

export function emptyBadgeStats() {
  return {
    firstAttempts: 0, last10AllCorrect: false, kwtFull: 0, wordFormationCorrect: 0, perfectTaskEvent: false,
    streakCurrent: 0, goalMetDays: 0, writingSubmitted: 0, genresSubmitted: 0, listeningPartsCompleted: 0,
    recordings: 0, speakingPartsAssessed: 0, vocabReviews: 0, errorCardsRetired: 0, minitestsPassed: 0,
    mocksCompleted: 0, bestMockOverall: null, level: 1,
  };
}

// `count` + `target` make a counted badge (progress x/target); `test` is used for the others.
const counted = (id, name, descriptionEs, icon, tier, xp, stat, target) => ({ id, name, descriptionEs, icon, tier, xp, stat, target });
const flag = (id, name, descriptionEs, icon, tier, xp, test) => ({ id, name, descriptionEs, icon, tier, xp, test });

export const BADGES = [
  counted('first-answer', 'Primer paso', 'Responde tu primera pregunta.', 'footprints', 'bronze', 25, 'firstAttempts', 1),
  counted('streak-3', 'Calentando motores', 'Estudia 3 días seguidos.', 'flame', 'bronze', 25, 'streakCurrent', 3),
  counted('streak-7', 'Semana redonda', 'Estudia 7 días seguidos.', 'flame', 'silver', 50, 'streakCurrent', 7),
  counted('streak-30', 'Imparable', 'Estudia 30 días seguidos.', 'flame', 'gold', 100, 'streakCurrent', 30),
  counted('goal-7', 'Objetivo cumplido ×7', 'Cumple el objetivo diario en 7 días distintos.', 'target', 'silver', 50, 'goalMetDays', 7),
  counted('answers-100', 'Centenario', 'Responde 100 preguntas por primera vez.', 'list-checks', 'bronze', 25, 'firstAttempts', 100),
  counted('answers-500', 'Medio millar', 'Responde 500 preguntas por primera vez.', 'medal', 'gold', 100, 'firstAttempts', 500),
  flag('sharpshooter', 'Francotirador', 'Acierta tus últimas 10 preguntas seguidas.', 'crosshair', 'silver', 50, (s) => s.last10AllCorrect),
  flag('perfect-task', 'Tarea perfecta', 'Termina una tarea de Reading y Use of English sin ningún fallo.', 'sparkles', 'silver', 50, (s) => s.perfectTaskEvent),
  counted('kwt-20', 'Transformista', 'Consigue la nota completa en 20 transformaciones.', 'repeat', 'silver', 50, 'kwtFull', 20),
  counted('wordform-30', 'Forjador de palabras', 'Acierta 30 huecos de formación de palabras.', 'hammer', 'silver', 50, 'wordFormationCorrect', 30),
  counted('first-writing', 'Primera entrega', 'Entrega tu primer Writing.', 'pen-line', 'bronze', 25, 'writingSubmitted', 1),
  counted('writing-10', 'Pluma constante', 'Entrega 10 textos de Writing.', 'feather', 'gold', 100, 'writingSubmitted', 10),
  counted('all-genres', 'Todoterreno', 'Escribe los 5 géneros: essay, article, email o letter, report y review.', 'layers', 'gold', 100, 'genresSubmitted', 5),
  counted('good-ear', 'Buen oído', 'Completa Listening en las partes 1, 2, 3 y 4.', 'ear', 'silver', 50, 'listeningPartsCompleted', 4),
  counted('brave-voice', 'Voz valiente', 'Graba tu primera respuesta de Speaking.', 'mic', 'bronze', 25, 'recordings', 1),
  counted('speaker-all', 'Speaking completo', 'Autoevalúa las partes 1 a 4 de Speaking.', 'message-circle', 'silver', 50, 'speakingPartsAssessed', 4),
  counted('cards-200', 'Memoria de elefante', 'Repasa 200 tarjetas de vocabulario.', 'brain', 'silver', 50, 'vocabReviews', 200),
  counted('errors-25', 'Cazador de errores', 'Domina 25 errores hasta retirarlos del repaso.', 'shield-check', 'gold', 100, 'errorCardsRetired', 25),
  counted('theory-5', 'Teórico', 'Aprueba 5 mini-tests de teoría.', 'book-open', 'silver', 50, 'minitestsPassed', 5),
  counted('mock-complete', 'Simulacro superado', 'Completa un simulacro entero.', 'trophy', 'gold', 100, 'mocksCompleted', 1),
  flag('b2-ready', 'Nivel B2', 'Consigue 160 o más en la nota global de un simulacro.', 'graduation-cap', 'gold', 100, (s) => s.bestMockOverall !== null && s.bestMockOverall >= 160),
  flag('c1-spark', 'Chispa C1', 'Consigue 180 o más en la nota global de un simulacro.', 'star', 'holo', 200, (s) => s.bestMockOverall !== null && s.bestMockOverall >= 180),
  counted('level-10', 'Mitad del camino', 'Llega al nivel 10.', 'mountain', 'silver', 0, 'level', 10),
  counted('level-20', 'Cima', 'Llega al nivel 20.', 'crown', 'holo', 0, 'level', 20),
];

function earnedBy(badge, stats) {
  return badge.test ? Boolean(badge.test(stats)) : stats[badge.stat] >= badge.target;
}

/**
 * Ids of the badges newly earned, in table order.
 * @param {BadgeStats} stats
 * @param {string[]} unlockedIds
 */
export function evaluateBadges(stats, unlockedIds) {
  const unlocked = new Set(unlockedIds);
  return BADGES.filter((badge) => !unlocked.has(badge.id) && earnedBy(badge, stats)).map((b) => b.id);
}

/** Progress x/target of a counted badge, null for the others. */
export function badgeProgress(id, stats) {
  const badge = BADGES.find((b) => b.id === id);
  if (!badge) throw new Error(`Unknown badge "${id}"`);
  if (!badge.stat) return null;
  return { current: Math.min(stats[badge.stat], badge.target), target: badge.target };
}
