import { lazy } from 'react';

export const routes = [{ path: '/search', component: lazy(() => import('./SearchPage.jsx')), titleEs: 'Buscar' }];
