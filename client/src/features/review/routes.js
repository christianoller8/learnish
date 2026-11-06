import { lazy } from 'react';

export const routes = [{ path: '/review', component: lazy(() => import('./ReviewPage.jsx')), titleEs: 'Repaso' }];
