import { lazy } from 'react';

/** Mock exam routes (ARCHITECTURE §8.3): list, the running session (focus layout). */
export const routes = [
  { path: '/exams', component: lazy(() => import('./ExamsPage.jsx')), titleEs: 'Simulacros' },
  { path: '/exams/session/:sessionId', component: lazy(() => import('./ExamRunnerPage.jsx')), titleEs: 'Simulacro', layout: 'focus' },
];
