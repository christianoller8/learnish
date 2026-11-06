import { lazy } from 'react';

export const routes = [{ path: '/plan', component: lazy(() => import('./PlanPage.jsx')), titleEs: 'Plan de hoy' }];
