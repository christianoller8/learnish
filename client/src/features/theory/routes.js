import { lazy } from 'react';

export const routes = [
  { path: '/theory', component: lazy(() => import('./IndexPage.jsx')), titleEs: 'Teoría' },
  { path: '/theory/:topicId', component: lazy(() => import('./TopicPage.jsx')), titleEs: 'Teoría' },
];
