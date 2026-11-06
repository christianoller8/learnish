import { formatMinutes, formatPercent } from '../../lib/utils/format.js';
import { plural } from '../../lib/utils/plural.js';

/** Pure view logic of the weekly summary and the weekly challenges (MEJORAS R11, R20). */

/**
 * Inicio shows last week's summary once: only if that week had a studied day and its Monday was not acknowledged.
 * @param {import('../../lib/api/types.js').WeeklySummary|undefined} summary
 * @param {string|null|undefined} seenWeek  `profile.weeklySeenWeek`
 */
export function shouldShowWeekly(summary, seenWeek) {
  return Boolean(summary && summary.studiedDays >= 1 && summary.weekStart !== seenWeek);
}

const signed = (n) => (n > 0 ? '+' : n < 0 ? '-' : '');

function delta(diff, unit) {
  if (diff === 0) return { kind: 'flat', text: 'Igual que la anterior' };
  const abs = Math.abs(diff);
  return { kind: diff > 0 ? 'up' : 'down', text: `${signed(diff)}${unit === 'XP' ? `${abs} XP` : plural(abs, 'punto', 'puntos')}` };
}

/**
 * What the weekly card shows.
 * @param {import('../../lib/api/types.js').WeeklySummary} s
 */
export function weeklyView(s) {
  const answered = s.firstAttempts.count > 0;
  const prev = s.previous;
  const prevAnswered = prev && prev.firstAttempts > 0;

  const facts = [
    { id: 'studied', text: `${plural(s.studiedDays, 'día', 'días')} de estudio` },
    s.frozenDays > 0 && { id: 'frozen', text: plural(s.frozenDays, 'día protegido', 'días protegidos') },
    s.goalMetDays > 0 && { id: 'goal', text: plural(s.goalMetDays, 'día con el objetivo cumplido', 'días con el objetivo cumplido') },
    s.minutes > 0 && { id: 'minutes', text: formatMinutes(s.minutes) },
    s.tasksCompleted > 0 && { id: 'tasks', text: plural(s.tasksCompleted, 'tarea', 'tareas') },
    s.vocabReviews > 0 && { id: 'vocab', text: plural(s.vocabReviews, 'tarjeta de vocabulario', 'tarjetas de vocabulario') },
    s.errorReviews > 0 && { id: 'errors', text: plural(s.errorReviews, 'repaso de errores', 'repasos de errores') },
  ].filter(Boolean);

  const earned = [
    s.stickers > 0 && plural(s.stickers, 'cromo', 'cromos'),
    s.badges.length > 0 && `${plural(s.badges.length, 'insignia', 'insignias')}: ${s.badges.map((b) => b.name).join(', ')}`,
    s.challenges.completed > 0 && `${s.challenges.completed} de ${s.challenges.total} retos superados`,
  ].filter(Boolean);

  return {
    facts,
    earned,
    accuracyText: answered ? formatPercent(s.firstAttempts.accuracy * 100) : '—',
    accuracyDelta: answered && prevAnswered ? delta(Math.round((s.firstAttempts.accuracy - prev.accuracy) * 100), 'points') : null,
    xpDelta: prev ? delta(s.xp - prev.xp, 'XP') : null,
  };
}

/**
 * One weekly challenge row.
 * @param {import('../../lib/api/types.js').WeeklyChallenge} c
 */
export function challengeView(c) {
  const shown = Math.min(c.progress, c.target);
  return {
    ratio: c.target > 0 ? shown / c.target : 0,
    done: c.completedAt != null || c.progress >= c.target,
    progressText: `${shown} de ${c.target}`,
  };
}

/** "Quedan 3 días", "Queda 1 día", "Termina hoy". */
export function daysLeftText(daysLeft) {
  if (daysLeft <= 0) return 'Termina hoy';
  return `${daysLeft === 1 ? 'Queda' : 'Quedan'} ${plural(daysLeft, 'día', 'días')}`;
}
