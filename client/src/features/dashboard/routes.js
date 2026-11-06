import { lazy } from 'react';

export const routes = [{ path: '/', component: lazy(() => import('./DashboardPage.jsx')), titleEs: 'Inicio' }];
