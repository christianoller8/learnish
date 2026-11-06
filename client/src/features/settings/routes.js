import { lazy } from 'react';

export const routes = [
  { path: '/settings', component: lazy(() => import('./SettingsPage.jsx')), titleEs: 'Ajustes' },
  { path: '/welcome', component: lazy(() => import('./WelcomePage.jsx')), titleEs: 'Bienvenida', layout: 'bare' },
];
