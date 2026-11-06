import { lazy } from 'react';

/** Speaking routes (ARCHITECTURE §8.3): task list and a part session (focus layout). */
export const routes = [
  { path: '/speaking', component: lazy(() => import('./SpeakingHomePage.jsx')), titleEs: 'Speaking' },
  { path: '/speaking/task/:taskId', component: lazy(() => import('./SpeakingTaskPage.jsx')), titleEs: 'Speaking', layout: 'focus' },
];
