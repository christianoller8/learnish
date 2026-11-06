import { lazy } from 'react';

/** Practice routes (ARCHITECTURE §8.3). The player and error review use the focus layout. */
export const routes = [
  { path: '/practice', component: lazy(() => import('./PracticeHomePage.jsx')), titleEs: 'Práctica' },
  { path: '/practice/type/:type', component: lazy(() => import('./TypePage.jsx')), titleEs: 'Práctica' },
  { path: '/practice/task/:taskId', component: lazy(() => import('./TaskPlayerPage.jsx')), titleEs: 'Práctica', layout: 'focus' },
  { path: '/review/errors/play', component: lazy(() => import('./review/ErrorReviewPage.jsx')), titleEs: 'Repaso de errores', layout: 'focus' },
];
