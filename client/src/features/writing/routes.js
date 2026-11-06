import { lazy } from 'react';

/** Writing routes (ARCHITECTURE §8.3): task list, editor (focus layout) and submission. */
export const routes = [
  { path: '/writing', component: lazy(() => import('./WritingHomePage.jsx')), titleEs: 'Writing' },
  { path: '/writing/task/:taskId', component: lazy(() => import('./WritingEditorPage.jsx')), titleEs: 'Writing', layout: 'focus' },
  { path: '/writing/task/:taskId/history', component: lazy(() => import('./HistoryPage.jsx')), titleEs: 'Writing' },
  { path: '/writing/submission/:id', component: lazy(() => import('./SubmissionPage.jsx')), titleEs: 'Writing' },
];
