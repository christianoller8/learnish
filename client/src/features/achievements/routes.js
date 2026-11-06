import { lazy } from 'react';

export const routes = [{ path: '/achievements', component: lazy(() => import('./AchievementsPage.jsx')), titleEs: 'Logros' }];
