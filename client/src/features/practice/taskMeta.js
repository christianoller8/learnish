/**
 * Static knowledge about task types shared by the practice screens (names, routes, durations).
 * The component of a task always comes from the server; nothing here deduces it.
 */

/** Papers in exam order for the catalogue tabs. */
export const PAPER_ORDER = ['rue', 'listening', 'writing', 'speaking'];

export const PAPER_LABEL = {
  rue: 'Reading and Use of English',
  listening: 'Listening',
  writing: 'Writing',
  speaking: 'Speaking',
};

const LABELS = {
  'rue.p1': { part: 'Part 1', name: 'Multiple-choice cloze' },
  'rue.p2': { part: 'Part 2', name: 'Open cloze' },
  'rue.p3': { part: 'Part 3', name: 'Word formation' },
  'rue.p4': { part: 'Part 4', name: 'Key word transformation' },
  'rue.p5': { part: 'Part 5', name: 'Multiple choice' },
  'rue.p6': { part: 'Part 6', name: 'Gapped text' },
  'rue.p7': { part: 'Part 7', name: 'Multiple matching' },
  'listening.p1': { part: 'Part 1', name: 'Short extracts' },
  'listening.p2': { part: 'Part 2', name: 'Sentence completion' },
  'listening.p3': { part: 'Part 3', name: 'Multiple matching' },
  'listening.p4': { part: 'Part 4', name: 'Interview' },
  'writing.p1': { part: 'Part 1', name: 'Essay' },
  'writing.p2': { part: 'Part 2', name: 'Article, email, letter, report or review' },
  'speaking.p1': { part: 'Part 1', name: 'Interview' },
  'speaking.p2': { part: 'Part 2', name: 'Long turn' },
  'speaking.p3': { part: 'Part 3', name: 'Collaborative task' },
  'speaking.p4': { part: 'Part 4', name: 'Discussion' },
  drill: { part: 'Mini-test', name: 'Use of English' },
};

/** Typical minutes per task (shown right-aligned on rows, DESIGN.md §1.6). */
const MINUTES = {
  'rue.p1': 12,
  'rue.p2': 12,
  'rue.p3': 12,
  'rue.p4': 14,
  'rue.p5': 16,
  'rue.p6': 14,
  'rue.p7': 14,
  'listening.p1': 12,
  'listening.p2': 10,
  'listening.p3': 8,
  'listening.p4': 12,
  'writing.p1': 40,
  'writing.p2': 40,
  'speaking.p1': 5,
  'speaking.p2': 6,
  'speaking.p3': 6,
  'speaking.p4': 5,
  drill: 8,
};

/** @param {string} type */
export function typeLabel(type) {
  return LABELS[type] ?? { part: type, name: type };
}

/** @param {string} type */
export function estimatedMinutes(type) {
  return MINUTES[type] ?? 10;
}

/** @param {string} type  @returns {'rue'|'listening'|'writing'|'speaking'} */
export function paperOfType(type) {
  if (type === 'drill') return 'rue';
  return /** @type {any} */ (type.split('.')[0]);
}

/**
 * Where a task opens. Objective tasks use the shared player; Writing and Speaking have their own screens.
 * @param {string} type
 * @param {string} taskId
 * @param {Record<string, string>} [params]
 */
export function routeForTask(type, taskId, params) {
  const paper = paperOfType(type);
  const base = type === 'drill' || paper === 'rue' || paper === 'listening' ? '/practice/task' : `/${paper}/task`;
  const search = new URLSearchParams(params ?? {}).toString();
  return `${base}/${taskId}${search ? `?${search}` : ''}`;
}

/**
 * First task not completed yet (started ones first in list order), or null.
 * @param {{ id: string, status: string }[]} tasks
 */
export function nextTask(tasks) {
  return tasks.find((t) => t.status !== 'completed') ?? null;
}

/**
 * Album sticker of a task inside an album page.
 * @param {{ stickers?: { taskId: string }[] } | null | undefined} page
 * @param {string} taskId
 */
export function stickerFor(page, taskId) {
  return page?.stickers?.find((s) => s.taskId === taskId) ?? null;
}
