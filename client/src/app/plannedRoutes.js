import { ComingSoonPage } from './StatusPages.jsx';

/**
 * Routes of ARCHITECTURE §8.3 whose feature may not exist yet. A planned route is used only when no feature
 * registers the same path, so pages added in wave B replace the "Esta sección está en camino" placeholder
 * without anyone editing this file.
 * @type {import('../lib/router/registry.js').RouteDef[]}
 */
export const PLANNED_ROUTES = [
  { path: '/', titleEs: 'Inicio' },
  { path: '/plan', titleEs: 'Plan de hoy' },
  { path: '/theory', titleEs: 'Teoría' },
  { path: '/theory/:topicId', titleEs: 'Teoría' },
  { path: '/practice', titleEs: 'Práctica' },
  { path: '/practice/type/:type', titleEs: 'Práctica' },
  { path: '/practice/task/:taskId', titleEs: 'Práctica', layout: 'focus' },
  { path: '/review', titleEs: 'Repaso' },
  { path: '/review/errors/play', titleEs: 'Repaso', layout: 'focus' },
  { path: '/flashcards', titleEs: 'Vocabulario' },
  { path: '/flashcards/:deck', titleEs: 'Vocabulario', layout: 'focus' },
  { path: '/writing', titleEs: 'Writing' },
  { path: '/writing/task/:taskId', titleEs: 'Writing', layout: 'focus' },
  { path: '/writing/submission/:id', titleEs: 'Writing' },
  { path: '/speaking', titleEs: 'Speaking' },
  { path: '/speaking/task/:taskId', titleEs: 'Speaking', layout: 'focus' },
  { path: '/exams', titleEs: 'Simulacros' },
  { path: '/exams/session/:sessionId', titleEs: 'Simulacro', layout: 'focus' },
  { path: '/exams/session/:sessionId/report', titleEs: 'Informe del simulacro' },
  { path: '/progress', titleEs: 'Progreso' },
  { path: '/achievements', titleEs: 'Logros' },
].map((route) => ({ ...route, component: ComingSoonPage }));

/**
 * Adds planned placeholders for the paths the registry does not cover.
 * @param {import('../lib/router/registry.js').RouteDef[]} registry
 */
export function withPlanned(registry) {
  const have = new Set(registry.map((r) => r.path));
  return [...registry, ...PLANNED_ROUTES.filter((r) => !have.has(r.path))];
}
