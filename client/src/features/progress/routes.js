import { lazy } from 'react';

export const routes = [{ path: '/progress', component: lazy(() => import('./ProgressPage.jsx')), titleEs: 'Progreso' }];
