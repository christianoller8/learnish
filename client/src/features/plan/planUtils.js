import { skillMeta } from '../../design/skills.js';

/**
 * Pure helpers over the daily plan (`GET /api/plan/today`, ARCHITECTURE §6.9 / §7.6).
 * @typedef {{ id: string, kind: string, titleEs: string, subtitleEs: string, route: string, estMinutes: number,
 *   xpEstimate: number, target: number, progress: number, done: boolean, albumNumber: number|null, stickerObtained: boolean }} PlanItem
 */

/** Totals of the plan: everything, and what is still pending. */
export function planTotals(items) {
  const list = items ?? [];
  const pending = list.filter((i) => !i.done);
  const sum = (arr, key) => arr.reduce((total, i) => total + (Number(i[key]) || 0), 0);
  return {
    count: list.length,
    pending: pending.length,
    minutes: sum(list, 'estMinutes'),
    pendingMinutes: sum(pending, 'estMinutes'),
    xp: sum(list, 'xpEstimate'),
    pendingXp: sum(pending, 'xpEstimate'),
  };
}

/** First item still to do, or null. */
export function firstPending(items) {
  return (items ?? []).find((i) => !i.done) ?? null;
}

/** "2 de 6" for a multi-step item in progress; null otherwise. */
export function progressLabel(item) {
  if (!item || item.done || !(item.target > 1) || !(item.progress > 0)) return null;
  return `${item.progress} de ${item.target}`;
}

/** Task id of `/practice/task/<id>`, `/writing/task/<id>` or `/speaking/task/<id>` routes. */
export function taskIdFromRoute(route) {
  const match = /\/task\/([^/?#]+)/.exec(route ?? '');
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Component of a plan item. Production kinds carry it; practice tasks are looked up in the album
 * (the plan item itself has no component, and the UI never deduces it from a task id).
 * @returns {string|null}
 */
export function itemComponent(item, album) {
  if (item.kind === 'writing-submit') return 'writing';
  if (item.kind === 'speaking-session') return 'speaking';
  if (item.kind !== 'practice-task') return null;
  const taskId = taskIdFromRoute(item.route);
  if (!taskId || !album?.pages) return null;
  for (const page of album.pages) {
    const sticker = page.stickers.find((s) => s.taskId === taskId);
    if (sticker) return sticker.component ?? null;
  }
  return null;
}

/** One sentence that says why an item is in today's plan (shown on /plan). */
export function planWhy(item, plan, component) {
  switch (item.kind) {
    case 'srs-errors':
      return 'Tus errores vencen hoy: repasarlos ahora es lo que más rinde.';
    case 'srs-vocab':
      return 'Las tarjetas se repiten justo antes de que las olvides.';
    case 'practice-task':
      if (component && component === plan?.focusComponent) return `${skillMeta(component).label} es tu componente más bajo.`;
      return 'Cubre un punto débil o una parte que llevas tiempo sin tocar.';
    case 'writing-submit':
      return 'Llevas unos días sin entregar una redacción.';
    case 'speaking-session':
      return 'Llevas unos días sin practicar Speaking.';
    case 'theory-topic':
      return 'Es el tema que más has fallado en los últimos 14 días.';
    case 'mock-exam':
      return 'Toca un simulacro para medir dónde estás.';
    case 'guide-review':
    case 'rest':
      return 'Repasa la guía y descansa: lo importante ya está hecho.';
    default:
      return '';
  }
}

/** Icon (sprite name) for items that are not tasks of a component. */
export const KIND_ICON = {
  'srs-errors': 'repeat-clock',
  'srs-vocab': 'cards',
  'practice-task': 'pencil',
  'writing-submit': 'pen-line',
  'speaking-session': 'mic',
  'theory-topic': 'book',
  'mock-exam': 'stopwatch',
  'guide-review': 'book-open',
  rest: 'moon',
};
