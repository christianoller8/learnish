import { TOUR_TARGETS } from './targets.js';

/**
 * Steps of the guided tour (MEJORAS R20). `desktop` is the selector used from 768 px (the rail uses the
 * `data-nav` attributes that already exist); `mobile` is the equivalent tab of the bottom bar (`data-tab`),
 * falling back to `desktop` when the target is shared (top bar, Home content). `optional` steps belong to a
 * page that may not be on screen: they are simply skipped when their target is missing.
 *
 * @typedef {{ id: string, title: string, text: string, desktop: string, mobile?: string, optional?: boolean }} TourStep
 */

const nav = (id) => `[data-nav="${id}"]`;
const tab = (id) => `[data-tab="${id}"]`;
const tour = (id) => `[data-tour="${id}"]`;

/** @type {TourStep[]} */
export const TOUR_STEPS = [
  { id: 'home', title: 'Inicio', text: 'Tu plan de hoy, la racha y el objetivo diario.', desktop: nav('home'), mobile: tab('home') },
  { id: TOUR_TARGETS.homePlan, title: 'Tu plan de hoy', text: 'Las tareas justas para hoy, ordenadas para que solo tengas que empezar.', desktop: tour(TOUR_TARGETS.homePlan), optional: true },
  { id: TOUR_TARGETS.homeChallenges, title: 'Retos de la semana', text: 'Tres retos nuevos cada lunes. Cada uno da 60 XP.', desktop: tour(TOUR_TARGETS.homeChallenges), optional: true },
  { id: 'theory', title: 'Teoría', text: 'Fichas de gramática con mini-test y guías de cada parte del examen.', desktop: nav('theory'), mobile: tab('study') },
  { id: 'practice', title: 'Práctica', text: 'Todas las partes del examen. También puedes pedir ejercicios nuevos a la IA.', desktop: nav('practice'), mobile: tab('study') },
  { id: 'exams', title: 'Simulacros', text: 'Exámenes completos con tiempo real y nota estimada.', desktop: nav('exams'), mobile: tab('study') },
  { id: 'review', title: 'Repaso', text: 'Tus errores vuelven justo antes de que los olvides.', desktop: nav('review'), mobile: tab('review') },
  { id: 'flashcards', title: 'Vocabulario', text: 'Tarjetas con repetición espaciada y pronunciación.', desktop: nav('flashcards'), mobile: tab('review') },
  { id: 'progress', title: 'Progreso', text: 'Tu evolución por componente y si llegas al B2.', desktop: nav('progress'), mobile: tab('progress') },
  { id: 'achievements', title: 'Logros', text: 'El álbum, las insignias y los retos de la semana.', desktop: nav('achievements'), mobile: tab('progress') },
  { id: TOUR_TARGETS.search, title: 'Búsqueda', text: 'Busca lo que quieras con Ctrl K, aunque lo escribas con erratas.', desktop: tour(TOUR_TARGETS.search) },
  { id: TOUR_TARGETS.streak, title: 'Racha y XP', text: 'Tu racha, con sus protectores, y tu XP.', desktop: tour(TOUR_TARGETS.streak) },
  { id: 'settings', title: 'Ajustes', text: 'Tamaño del texto, sonidos, recordatorio y tu clave de IA.', desktop: nav('settings'), mobile: tab('more') },
];
