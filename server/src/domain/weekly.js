// Weekly summary helpers (MEJORAS R11). Pure.
import { addDays, mondayOf } from './dates.js';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const NUMBER = new Intl.NumberFormat('es-ES');

const parts = (day) => {
  const [year, month, date] = day.split('-').map(Number);
  return { year, month: MONTHS[month - 1], date };
};

/** Monday of the last week that has ended (the week before the one that contains `today`). */
export function lastFinishedWeek(today) {
  return addDays(mondayOf(today), -7);
}

/** "del 2 al 8 de noviembre" or "del 26 de octubre al 1 de noviembre" (the year only when the week crosses it). */
export function weekRangeEs(weekStart) {
  const from = parts(weekStart);
  const to = parts(addDays(weekStart, 6));
  if (from.year !== to.year) return `del ${from.date} de ${from.month} de ${from.year} al ${to.date} de ${to.month} de ${to.year}`;
  if (from.month !== to.month) return `del ${from.date} de ${from.month} al ${to.date} de ${to.month}`;
  return `del ${from.date} al ${to.date} de ${to.month}`;
}

/**
 * @param {{ weekStart: string, studiedDays: number, xp: number, accuracy: number | null, previousAccuracy: number | null }} input accuracies are ratios 0..1
 */
export function weekHeadlineEs({ weekStart, studiedDays, xp, accuracy, previousAccuracy }) {
  const days = `${studiedDays} ${studiedDays === 1 ? 'día' : 'días'} de estudio`;
  const xpText = `${NUMBER.format(xp)} XP`;
  if (accuracy === null) return `Semana ${weekRangeEs(weekStart)}: ${days} y ${xpText}.`;
  const percent = Math.round(accuracy * 100);
  let change = '';
  if (previousAccuracy !== null) {
    const diff = percent - Math.round(previousAccuracy * 100);
    change = ` (${diff < 0 ? '-' : '+'}${Math.abs(diff)} ${Math.abs(diff) === 1 ? 'punto' : 'puntos'})`;
  }
  return `Semana ${weekRangeEs(weekStart)}: ${days}, ${xpText} y ${percent} % de acierto${change}.`;
}
