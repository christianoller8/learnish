import { lazy } from 'react';

export const routes = [{ path: '/sandbox', component: lazy(() => import('./Pruebas.jsx')), titleEs: 'Pruebas' }];
