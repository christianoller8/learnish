import { lazy } from 'react';

/** AI-generated practice (MEJORAS R18): the list and the form. Playing one uses the normal `/practice/task/:id`. */
export const routes = [
  { path: '/practice/generated', component: lazy(() => import('./GeneratedListPage.jsx')), titleEs: 'Ejercicios generados' },
  { path: '/practice/generated/new', component: lazy(() => import('./GeneratePage.jsx')), titleEs: 'Generar un ejercicio' },
];
