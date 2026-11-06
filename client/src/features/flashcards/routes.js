import { lazy } from 'react';

export const routes = [
  { path: '/flashcards', component: lazy(() => import('./DecksPage.jsx')), titleEs: 'Vocabulario' },
  { path: '/flashcards/:deck', component: lazy(() => import('./SessionPage.jsx')), titleEs: 'Vocabulario', layout: 'focus' },
];
