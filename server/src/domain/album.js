// Sticker album, a derived view (ARCHITECTURE §6.14 and §0.2). Pure.
import { componentOfType } from './components.js';

export const PAGE_ORDER = [
  'rue.p1', 'rue.p2', 'rue.p3', 'rue.p4', 'rue.p5', 'rue.p6', 'rue.p7',
  'listening.p1', 'listening.p2', 'listening.p3', 'listening.p4',
  'writing.p1', 'writing.p2',
  'speaking.p1', 'speaking.p2', 'speaking.p3', 'speaking.p4',
  'drill', 'exam',
];

const PAGE_TITLES = {
  'rue.p1': 'Reading y Use of English · Parte 1', 'rue.p2': 'Reading y Use of English · Parte 2', 'rue.p3': 'Reading y Use of English · Parte 3',
  'rue.p4': 'Reading y Use of English · Parte 4', 'rue.p5': 'Reading y Use of English · Parte 5', 'rue.p6': 'Reading y Use of English · Parte 6',
  'rue.p7': 'Reading y Use of English · Parte 7', 'listening.p1': 'Listening · Parte 1', 'listening.p2': 'Listening · Parte 2',
  'listening.p3': 'Listening · Parte 3', 'listening.p4': 'Listening · Parte 4', 'writing.p1': 'Writing · Parte 1', 'writing.p2': 'Writing · Parte 2',
  'speaking.p1': 'Speaking · Parte 1', 'speaking.p2': 'Speaking · Parte 2', 'speaking.p3': 'Speaking · Parte 3', 'speaking.p4': 'Speaking · Parte 4',
  drill: 'Teoría', exam: 'Simulacros',
};

/** Spanish title of an album page. */
export function pageTitleEs(pageId) {
  return PAGE_TITLES[pageId];
}

/**
 * Slots of the album in order, numbered globally from 1.
 * @param {{ id: string, type: string, pool: string, title: string, sortOrder: number }[]} tasks
 * @param {{ id: string, title: string, sortOrder: number }[]} exams
 */
export function buildSlots(tasks, exams) {
  const slots = [];
  const byOrder = (a, b) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : 1);
  for (const pageId of PAGE_ORDER) {
    if (pageId === 'exam') {
      for (const exam of [...exams].sort(byOrder)) {
        slots.push({ taskId: exam.id, title: exam.title, pageId, component: null, variant: 'ink' });
      }
      continue;
    }
    const inPage = tasks.filter((t) => t.type === pageId && (t.pool === 'practice' || t.pool === 'minitest')).sort(byOrder);
    for (const task of inPage) {
      const component = componentOfType(task.type);
      slots.push({ taskId: task.id, title: task.title, pageId, component, variant: pageId === 'drill' ? 'paper' : component });
    }
  }
  return slots.map((slot, i) => ({ number: i + 1, ...slot }));
}

/**
 * @param {object} input
 * @param {Record<string, {obtainedAt: number, score: number|null, maxScore: number|null}>} input.obtained by slot id
 * @param {number|null} input.albumSeenAt
 * @param {{ total: number, obtained: number }} input.badges
 */
export function buildAlbum({ tasks, exams, obtained, albumSeenAt, badges }) {
  const slots = buildSlots(tasks, exams).map((slot) => {
    const got = obtained[slot.taskId];
    return {
      number: slot.number,
      taskId: slot.taskId,
      title: slot.title,
      obtainedAt: got?.obtainedAt ?? null,
      score: got?.score ?? null,
      maxScore: got?.maxScore ?? null,
      variant: slot.variant,
      component: slot.component,
      isNew: Boolean(got) && (albumSeenAt === null || got.obtainedAt > albumSeenAt),
      pageId: slot.pageId,
    };
  });

  const pages = PAGE_ORDER.map((id) => ({ id, stickers: slots.filter((s) => s.pageId === id) }))
    .filter((page) => page.stickers.length > 0)
    .map((page) => ({
      id: page.id,
      titleEs: PAGE_TITLES[page.id],
      component: page.id === 'exam' ? null : componentOfType(page.id),
      stickers: page.stickers.map((slot) => {
        const sticker = { ...slot };
        delete sticker.pageId;
        return sticker;
      }),
    }));

  const recent = slots
    .filter((s) => s.obtainedAt !== null)
    .sort((a, b) => b.obtainedAt - a.obtainedAt || b.number - a.number)
    .slice(0, 8)
    .map((s) => ({ number: s.number, taskId: s.taskId, component: s.component, variant: s.variant, obtainedAt: s.obtainedAt, isNew: s.isNew }));

  return {
    total: slots.length,
    obtained: slots.filter((s) => s.obtainedAt !== null).length,
    albumSeenAt,
    pages,
    badgePage: { total: badges.total, obtained: badges.obtained },
    recent,
  };
}
