/**
 * Navigation model (DESIGN.md §4.6, ARCHITECTURE §8.3). Rail groups are separated without labels;
 * "Pruebas" (sandbox) is always visible. Writing, Speaking and Listening are entered from Práctica,
 * so those routes keep "Práctica" active.
 */

const starts = (path, prefix) => path === prefix || path.startsWith(`${prefix}/`);

/** @typedef {{ id: string, label: string, icon: string, href: string, group: number, match: (path: string) => boolean }} NavItem */

/** @type {NavItem[]} */
export const RAIL_ITEMS = [
  { id: 'home', label: 'Inicio', icon: 'home', href: '/', group: 0, match: (p) => p === '/' || starts(p, '/plan') },
  { id: 'theory', label: 'Teoría', icon: 'book', href: '/theory', group: 0, match: (p) => starts(p, '/theory') },
  { id: 'practice', label: 'Práctica', icon: 'pencil', href: '/practice', group: 0, match: (p) => starts(p, '/practice') || starts(p, '/writing') || starts(p, '/speaking') },
  { id: 'exams', label: 'Simulacros', icon: 'stopwatch', href: '/exams', group: 0, match: (p) => starts(p, '/exams') },
  { id: 'review', label: 'Repaso', icon: 'repeat-clock', href: '/review', group: 1, match: (p) => starts(p, '/review') },
  { id: 'flashcards', label: 'Vocabulario', icon: 'cards', href: '/flashcards', group: 1, match: (p) => starts(p, '/flashcards') },
  { id: 'progress', label: 'Progreso', icon: 'chart', href: '/progress', group: 2, match: (p) => starts(p, '/progress') },
  { id: 'achievements', label: 'Logros', icon: 'album', href: '/achievements', group: 2, match: (p) => starts(p, '/achievements') },
];

/** @type {NavItem[]} */
export const RAIL_BOTTOM = [
  { id: 'sandbox', label: 'Pruebas', icon: 'flask', href: '/sandbox', group: 3, match: (p) => starts(p, '/sandbox') },
  { id: 'settings', label: 'Ajustes', icon: 'sliders', href: '/settings', group: 3, match: (p) => starts(p, '/settings') },
];

/** Bottom tab bar on mobile (< 768 px). `sheet` tabs open a bottom sheet with their destinations. */
export const TABS = [
  { id: 'home', label: 'Inicio', icon: 'home', href: '/', match: (p) => p === '/' || starts(p, '/plan') },
  {
    id: 'study',
    label: 'Estudiar',
    icon: 'pencil',
    sheet: 'Estudiar',
    items: ['theory', 'practice', 'exams'],
    match: (p) => starts(p, '/theory') || starts(p, '/practice') || starts(p, '/writing') || starts(p, '/speaking') || starts(p, '/exams'),
  },
  { id: 'review', label: 'Repasar', icon: 'repeat-clock', sheet: 'Repasar', items: ['review', 'flashcards'], match: (p) => starts(p, '/review') || starts(p, '/flashcards') },
  { id: 'progress', label: 'Progreso', icon: 'chart', href: '/progress', match: (p) => starts(p, '/progress') || starts(p, '/achievements') },
  { id: 'more', label: 'Más', icon: 'more', sheet: 'Más', items: ['settings', 'sandbox'], extras: ['search', 'theme'], match: (p) => starts(p, '/settings') || starts(p, '/sandbox') || starts(p, '/search') },
];

const ALL = [...RAIL_ITEMS, ...RAIL_BOTTOM];
/** @param {string} id */
export const navItem = (id) => ALL.find((i) => i.id === id);

/**
 * Active rail item id for a path (or null).
 * @param {string} path
 */
export function activeRailId(path) {
  return ALL.find((item) => item.match(path))?.id ?? null;
}

/** Keyboard shortcut reference (DESIGN.md §10.2) shown in the shortcuts dialog and in Settings. */
export const SHORTCUTS = [
  { scope: 'Global', keys: ['Ctrl', 'K'], text: 'Abrir la búsqueda (también con /)' },
  { scope: 'Global', keys: ['?'], text: 'Ver los atajos de teclado' },
  { scope: 'Global', keys: ['Esc'], text: 'Cerrar el diálogo o la paleta' },
  { scope: 'Global', keys: ['['], text: 'Contraer o expandir el menú (desde 1280 px)' },
  { scope: 'Reproductor', keys: ['1', '–', '4'], text: 'Elegir opción (también A a D)' },
  { scope: 'Reproductor', keys: ['Intro'], text: 'Comprobar o pasar a la siguiente' },
  { scope: 'Reproductor', keys: ['←', '→'], text: 'Pregunta anterior o siguiente' },
  { scope: 'Reproductor', keys: ['F'], text: 'Marcar la pregunta' },
  { scope: 'Listening', keys: ['Espacio'], text: 'Reproducir o pausar' },
  { scope: 'Listening', keys: ['R'], text: 'Volver a empezar' },
  { scope: 'Listening', keys: ['Shift', 'R'], text: 'Repetir la frase' },
  { scope: 'Listening', keys: ['T'], text: 'Ver la transcripción (tras responder)' },
  { scope: 'Speaking', keys: ['Espacio'], text: 'Grabar o parar' },
  { scope: 'Speaking', keys: ['P'], text: 'Escuchar la grabación' },
  { scope: 'Tarjetas', keys: ['Espacio'], text: 'Girar la tarjeta' },
  { scope: 'Tarjetas', keys: ['P'], text: 'Escuchar la palabra o el ejemplo' },
  { scope: 'Tarjetas', keys: ['1', '–', '4'], text: 'Calificar' },
  { scope: 'Simulacro', keys: ['N'], text: 'Abrir el navegador de preguntas' },
];
