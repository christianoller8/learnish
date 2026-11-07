/**
 * Pure helpers for the command palette and the search page (ARCHITECTURE §8.12).
 */

/** Navigation commands of the "Ir a" group (filtered on the client). */
export const GO_TO = [
  { id: 'go-home', label: 'Inicio', icon: 'home', route: '/', keywords: 'inicio home plan hoy' },
  { id: 'go-theory', label: 'Teoría', icon: 'book', route: '/theory', keywords: 'teoria gramática guías fichas' },
  { id: 'go-practice', label: 'Práctica', icon: 'pencil', route: '/practice', keywords: 'practica tareas ejercicios reading use of english listening writing speaking' },
  { id: 'go-exams', label: 'Simulacros', icon: 'stopwatch', route: '/exams', keywords: 'simulacros examen mock' },
  { id: 'go-review', label: 'Repaso', icon: 'repeat-clock', route: '/review', keywords: 'repaso errores' },
  { id: 'go-flashcards', label: 'Vocabulario', icon: 'cards', route: '/flashcards', keywords: 'vocabulario tarjetas flashcards palabras' },
  { id: 'go-progress', label: 'Progreso', icon: 'chart', route: '/progress', keywords: 'progreso estadísticas' },
  { id: 'go-achievements', label: 'Logros', icon: 'album', route: '/achievements', keywords: 'logros álbum cromos insignias niveles' },
  { id: 'go-sandbox', label: 'Pruebas', icon: 'flask', route: '/sandbox', keywords: 'pruebas sandbox experimentos' },
  { id: 'go-settings', label: 'Ajustes', icon: 'sliders', route: '/settings', keywords: 'ajustes perfil tema clave api ia' },
];

const strip = (text) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/**
 * Filters the "Ir a" commands; an empty query returns all of them.
 * @param {string} query
 */
export function filterGoTo(query) {
  const q = strip(query.trim());
  if (!q) return GO_TO;
  return GO_TO.filter((item) => strip(`${item.label} ${item.keywords}`).includes(q));
}

/**
 * `#52`, `#052` or `52` with a leading hash -> sticker number; otherwise null.
 * @param {string} query
 * @returns {number|null}
 */
export function parseStickerQuery(query) {
  const match = /^\s*#\s*(\d{1,3})\s*$/.exec(query);
  if (!match) return null;
  const n = Number(match[1]);
  return n > 0 ? n : null;
}

/**
 * Route for opening the task behind a sticker.
 * @param {{ taskId: string, component?: string, variant?: string }} sticker
 */
export function routeForSticker(sticker) {
  if (sticker.variant === 'ink') return '/exams';
  if (sticker.variant === 'paper') return `/practice/task/${sticker.taskId}?mode=minitest`;
  if (sticker.component === 'writing') return `/writing/task/${sticker.taskId}`;
  if (sticker.component === 'speaking') return `/speaking/task/${sticker.taskId}`;
  return `/practice/task/${sticker.taskId}`;
}

/**
 * Finds a sticker by number in a `GET /api/album` payload.
 * @param {{ pages?: { stickers: { number: number, taskId: string, component?: string, variant?: string, title?: string }[] }[] } | undefined} album
 * @param {number} number
 */
export function findSticker(album, number) {
  for (const page of album?.pages ?? []) {
    const found = page.stickers.find((s) => s.number === number);
    if (found) return found;
  }
  return null;
}

/**
 * Splits server snippets that wrap matches in ⟦ ⟧ into plain/highlight segments (no HTML injection).
 * @param {string} text
 * @returns {{ text: string, mark: boolean }[]}
 */
export function splitHighlights(text) {
  const parts = [];
  const re = /⟦(.*?)⟧/gs;
  let last = 0;
  let match;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index), mark: false });
    parts.push({ text: match[1], mark: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), mark: false });
  return parts;
}

/**
 * Flattens the palette groups into one navigable list with stable option ids.
 * @param {{ key: string, label: string, items: object[] }[]} groups
 */
export function flattenGroups(groups) {
  let index = 0;
  return groups.flatMap((group) => group.items.map((item) => ({ ...item, group: group.key, optionId: `palette-opt-${index++}` })));
}

/**
 * Hint shown when the server fixed a typo to find results (`correctedQuery`), or null.
 * @param {string} typed  what the user wrote
 * @param {string|null|undefined} corrected
 */
export function correctionNotice(typed, corrected) {
  if (!corrected) return null;
  return `Sin resultados para «${typed.trim()}». Mostrando resultados de «${corrected}».`;
}
