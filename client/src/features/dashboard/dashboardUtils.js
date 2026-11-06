import { addDays, daysBetween, weekdayLetter } from '../../lib/utils/dates.js';
import { plural } from '../../lib/utils/plural.js';

const dayMonth = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long' });
function formatDayMonth(key) {
  const [y, m, d] = key.split('-').map(Number);
  return dayMonth.format(new Date(y, m - 1, d, 12));
}

/**
 * Home headline and lead for the plan phase (DESIGN.md §8.1 "Titulares por fase").
 * The days to the exam are computed from the dates so a past date is not confused with "no date".
 * @param {{ phase?: string, today: string, examDate: string|null, focusLabel: string, minutes: number, firstTitle?: string|null }} input
 * @returns {{ kind: 'no-date'|'past'|'exam-day'|'foundation'|'consolidation'|'final', title: string, lead: string|null, daysToExam: number|null }}
 */
export function headline({ phase, today, examDate, focusLabel, minutes, firstTitle }) {
  if (!examDate) return { kind: 'no-date', title: '¿Cuándo es tu examen?', lead: null, daysToExam: null };
  const days = daysBetween(today, examDate);
  if (days < 0) {
    return { kind: 'past', title: `Tu examen fue el ${formatDayMonth(examDate)}.`, lead: '¿Tienes nueva fecha?', daysToExam: days };
  }
  if (days === 0 || phase === 'exam-day') {
    return { kind: 'exam-day', title: 'Hoy es el examen.', lead: 'Repasa la guía, descansa y confía en lo que has trabajado.', daysToExam: 0 };
  }
  const title = days === 1 ? 'Falta 1 día.' : `Faltan ${plural(days, 'día', 'días')}.`;
  if (days <= 14) {
    return { kind: 'final', title, lead: `Recta final. Hoy, ${firstTitle || 'repasa y practica un poco'}.`, daysToExam: days };
  }
  if (days <= 60) {
    return { kind: 'consolidation', title, lead: `Toca afianzar: ${focusLabel} y un repaso de errores.`, daysToExam: days };
  }
  const mins = Math.max(1, Math.round(minutes));
  return { kind: 'foundation', title, lead: `Hoy toca reforzar ${focusLabel}. Tu plan dura ${plural(mins, 'minuto', 'minutos')}.`, daysToExam: days };
}

/**
 * Seven dots of the week (Monday to Sunday) for the streak panel.
 * @param {{ days: { date: string, studied: boolean, goalMet: boolean }[] }|undefined} week
 * @param {string} today  YYYY-MM-DD
 */
export function weekDots(week, today) {
  return (week?.days ?? []).map((day) => ({
    date: day.date,
    letter: weekdayLetter(day.date),
    studied: Boolean(day.studied),
    goalMet: Boolean(day.goalMet),
    frozen: Boolean(day.frozen),
    isToday: day.date === today,
    future: daysBetween(today, day.date) > 0,
  }));
}

/**
 * "Protectores: 1 de 2. El siguiente, al llegar a 14 días." (MEJORAS R11).
 * @param {{ available: number, max: number, nextAtStreak: number|null }|undefined} freezes
 */
export function freezeLine(freezes) {
  if (!freezes) return '';
  const base = `Protectores: ${freezes.available} de ${freezes.max}.`;
  if (freezes.available >= freezes.max) return `${base} Tienes el máximo.`;
  return freezes.nextAtStreak != null ? `${base} El siguiente, al llegar a ${plural(freezes.nextAtStreak, 'día', 'días')}.` : base;
}

/** One sentence under the daily-goal bar. */
export function goalHint({ goalXp, todayXp, met, bonusXp }) {
  if (met) return `Objetivo cumplido. Has ganado +${bonusXp} XP extra.`;
  if (todayXp <= 0) return `Con ${goalXp} XP cumples el objetivo, por ejemplo con una tarea de práctica.`;
  return `Te faltan ${Math.max(0, goalXp - todayXp)} XP para cumplir el objetivo.`;
}

/** Streak title and hint; `lit` is false when the flame should be an outline (at risk or none). */
export function streakLine({ current, studiedToday }) {
  if (!current) return { title: 'Sin racha todavía', hint: 'Tu primera tarea de hoy la empieza.', lit: false };
  const title = `Racha de ${plural(current, 'día', 'días')}`;
  return studiedToday
    ? { title, hint: `Vuelve mañana para llegar a ${current + 1}.`, lit: true }
    : { title, hint: 'Estudia hoy para no perderla.', lit: false };
}

/** Ring value (0..1) or null when there are no answers yet: an empty ring must not read as "0 %". */
export function ringValue(component) {
  return component && component.count > 0 ? component.accuracy : null;
}

const STEPS = [10, 20, 50, 100, 200, 500, 1000, 2000];

/** Axis maximum and gridline step for a column chart. At most six gridlines, 5 % headroom, the goal always fits. */
export function axisScale(max, goal = 0) {
  const m = Math.max(max, goal, 1);
  const step = STEPS.find((s) => m / s <= 6) ?? STEPS[STEPS.length - 1];
  return { max: Math.ceil((m * 1.05) / step) * step, step };
}

export function niceMax(max, goal = 0) {
  return axisScale(max, goal).max;
}

/**
 * Geometry of the XP column chart in SVG pixels. Columns are at most 24 px wide, centred in their slot.
 * @param {{ days: { date: string, xp: number }[], width: number, height: number, goalXp: number, today: string,
 *   padding?: { top: number, right: number, bottom: number, left: number } }} input
 */
export function barLayout({ days, width, height, goalXp, today, padding = { top: 12, right: 56, bottom: 28, left: 8 } }) {
  const plotW = Math.max(1, width - padding.left - padding.right);
  const plotH = Math.max(1, height - padding.top - padding.bottom);
  const baseline = height - padding.bottom;
  const peak = days.reduce((acc, d) => Math.max(acc, d.xp), 0);
  const { max, step } = axisScale(peak, goalXp);
  const slot = days.length ? plotW / days.length : plotW;
  const barW = Math.min(24, Math.max(4, slot * 0.62));
  const bars = days.map((day, i) => {
    const h = (day.xp / max) * plotH;
    return {
      date: day.date,
      xp: day.xp,
      x: padding.left + slot * i + (slot - barW) / 2,
      w: barW,
      y: baseline - h,
      h,
      isZero: day.xp <= 0,
      isToday: day.date === today,
    };
  });
  const ticks = [];
  for (let v = 0; v <= max; v += step) ticks.push({ value: v, y: baseline - (v / max) * plotH });
  return { max, step, bars, ticks, baseline, goalY: baseline - (goalXp / max) * plotH, plot: { x: padding.left, w: plotW, h: plotH }, slot };
}

/** "Has cumplido el objetivo 3 de los últimos 4 días." */
export function goalMetSummary(days) {
  if (!days?.length) return '';
  const met = days.filter((d) => d.goalMet).length;
  if (met === 0) return 'Todavía no has cumplido el objetivo estos días.';
  const span = days.length === 1 ? 'hoy' : `los últimos ${days.length} días`;
  return `Has cumplido el objetivo ${met} de ${span}.`;
}

/** "Parte 4 · Transformaciones…" -> "Parte 4" (the label before the middle dot). */
export function typeShort(titleEs) {
  return String(titleEs ?? '').split(' · ')[0];
}

/** Last `n` days ending at `today`, as day keys (oldest first). */
export function lastDays(today, n) {
  return Array.from({ length: n }, (_, i) => addDays(today, -(n - 1 - i)));
}
