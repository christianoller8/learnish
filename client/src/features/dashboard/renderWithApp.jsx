import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { Router } from 'wouter';
import { ApiProvider } from '../../lib/api/ApiProvider.jsx';
import { parseHash, useHashPath } from '../../lib/router/hashLocation.js';

/**
 * Test helper for the study screens: query client without retries, API double in context and the
 * app's hash router. `api` only needs the methods the screen calls.
 * Returns the Testing Library result plus the query client and the API double.
 */
export function renderWithApp(ui, { api = {}, route } = {}) {
  if (route) window.location.hash = `#${route}`;
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: 0 } } });
  const view = render(
    <ApiProvider client={api}>
      <QueryClientProvider client={queryClient}>
        <Router hook={useHashPath} searchHook={useHashPath.searchHook}>
          {ui}
        </Router>
      </QueryClientProvider>
    </ApiProvider>,
  );
  return { ...view, queryClient, api, currentPath: () => parseHash().path };
}

/** Realistic API payloads shared by the study tests (shapes copied from the real server). */
export const sample = {
  profile: { name: 'Ana', examDate: '2027-03-13', dailyGoalXp: 50, theme: 'system', motion: 'system', confetti: true, onboardingDone: true, aiConsent: false, createdAt: 1, targetScale: 160, weeklySeenWeek: null, tourDone: true, readingSize: 'm', contrast: 'system', sounds: false },
  plan: {
    date: '2026-11-05',
    phase: 'foundation',
    daysToExam: 128,
    focusComponent: 'use-of-english',
    generatedAt: 1,
    items: [
      { id: 'practice-task:rue-p2-001', kind: 'practice-task', titleEs: 'Practica Use of English, parte 2', subtitleEs: '8 preguntas', route: '/practice/task/rue-p2-001', estMinutes: 10, xpEstimate: 56, target: 1, progress: 0, done: false, albumNumber: 2, stickerObtained: false },
      { id: 'srs-errors:today', kind: 'srs-errors', titleEs: 'Repasa errores', subtitleEs: '6 errores', route: '/review/errors/play', estMinutes: 4.5, xpEstimate: 24, target: 6, progress: 2, done: false, albumNumber: null, stickerObtained: false },
      { id: 'srs-vocab:today', kind: 'srs-vocab', titleEs: 'Repasa vocabulario', subtitleEs: '5 tarjetas', route: '/flashcards', estMinutes: 1.5, xpEstimate: 10, target: 5, progress: 5, done: true, albumNumber: null, stickerObtained: false },
    ],
  },
  gamification: {
    xp: { total: 520, today: 35 },
    level: { level: 3, title: 'Aprendiz de gramática', xpIntoLevel: 20, xpForNextLevel: 400, progress: 0.05, isMax: false },
    levels: Array.from({ length: 20 }, (_, i) => ({ level: i + 1, title: `Nivel ${i + 1}`, xpToReach: 50 * (i + 1) * (i + 2) - 100 })),
    badges: [
      { id: 'first-answer', name: 'Primer paso', descriptionEs: 'Responde tu primera pregunta.', icon: 'footprints', tier: 'bronze', xp: 25, unlockedAt: 1700000000000, progress: { current: 1, target: 1 } },
      { id: 'streak-7', name: 'Semana redonda', descriptionEs: 'Estudia 7 días seguidos.', icon: 'flame', tier: 'silver', xp: 50, unlockedAt: null, progress: { current: 3, target: 7 } },
    ],
    streak: { current: 3, longest: 5, studiedToday: true, freezes: { available: 1, max: 2, nextAtStreak: 14, frozenDays: ['2026-11-06'], lastUsedDay: null } },
    dailyGoal: { goalXp: 50, todayXp: 35, met: false, bonusXp: 15 },
    week: {
      from: '2026-11-02',
      to: '2026-11-08',
      days: ['02', '03', '04', '05', '06', '07', '08'].map((d, i) => ({ date: `2026-11-${d}`, studied: i < 4, goalMet: i < 3, frozen: i === 4 })),
      tasksCompleted: 4,
      vocabReviews: 20,
      studyMinutes: 42,
    },
  },
  album: {
    total: 3,
    obtained: 1,
    albumSeenAt: null,
    pages: [
      {
        id: 'rue.p1',
        titleEs: 'Reading y Use of English · Parte 1',
        component: 'reading',
        stickers: [
          { number: 1, taskId: 'rue-p1-001', title: 'Plans, trains and small favours', obtainedAt: 1700000000000, score: 7, maxScore: 8, variant: 'reading', component: 'reading', isNew: true },
          { number: 2, taskId: 'rue-p1-002', title: 'Second reading', obtainedAt: null, score: null, maxScore: null, variant: 'reading', component: 'reading', isNew: false },
        ],
      },
      {
        id: 'rue.p2',
        titleEs: 'Reading y Use of English · Parte 2',
        component: 'use-of-english',
        stickers: [{ number: 3, taskId: 'rue-p2-001', title: 'A day out with the cousins', obtainedAt: null, score: null, maxScore: null, variant: 'use-of-english', component: 'use-of-english', isNew: false }],
      },
    ],
    badgePage: { total: 25, obtained: 1 },
    recent: [{ number: 1, taskId: 'rue-p1-001', component: 'reading', variant: 'reading', obtainedAt: 1700000000000, isNew: true }],
  },
  summary: {
    windowDays: 30,
    components: [
      { id: 'reading', labelEs: 'Reading', accuracy: 0.72, count: 186, estimatedScale: 171, averageCriterion: null },
      { id: 'use-of-english', labelEs: 'Use of English', accuracy: 0.52, count: 112, estimatedScale: 158, averageCriterion: null },
      { id: 'writing', labelEs: 'Writing', accuracy: 0.62, count: 3, estimatedScale: 160, averageCriterion: 3.1 },
      { id: 'listening', labelEs: 'Listening', accuracy: 0, count: 0, estimatedScale: null, averageCriterion: null },
      { id: 'speaking', labelEs: 'Speaking', accuracy: 0, count: 0, estimatedScale: null, averageCriterion: null },
    ],
    types: [
      { type: 'rue.p2', component: 'use-of-english', titleEs: 'Parte 2 · Cloze abierto', accuracy: 0.6, count: 40, tasksCompleted: 1, tasksTotal: 3 },
      { type: 'rue.p4', component: 'use-of-english', titleEs: 'Parte 4 · Transformaciones con palabra clave', accuracy: 0.38, count: 30, tasksCompleted: 1, tasksTotal: 3 },
    ],
    totals: { firstAttempts: 298, reviewAnswers: 12, tasksCompleted: 9, writingSubmitted: 3, speakingAssessed: 0, vocabReviews: 20, mocksCompleted: 0 },
    weakest: { component: 'use-of-english', type: 'rue.p4', recentAccuracy: 0.38, recentCount: 20 },
    mocks: [],
  },
  history(days = 14, endDay = '2026-11-05') {
    const end = new Date(`${endDay}T12:00:00Z`);
    return {
      days: Array.from({ length: days }, (_, i) => {
        const d = new Date(end.getTime() - (days - 1 - i) * 86400000).toISOString().slice(0, 10);
        const xp = i % 3 === 0 ? 0 : 20 + (i % 5) * 20;
        return { date: d, xp, firstScore: xp ? 6 : 0, firstMax: xp ? 8 : 0, accuracy: xp ? 0.75 : 0, reviews: 0, goalMet: xp >= 50, studied: xp > 0, minutes: xp / 4 };
      }),
    };
  },
  review: { errors: { due: 6, active: 9, retired: 2 }, vocab: { due: 5, newAvailable: 10, learning: 12, total: 40 } },
  componentSeries: {
    windowDays: 30,
    weeks: ['2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02'],
    series: [
      { component: 'reading', labelEs: 'Reading', points: [{ week: '2026-10-12', accuracy: 0.6, count: 20 }, { week: '2026-10-19', accuracy: null, count: 0 }, { week: '2026-10-26', accuracy: 0.66, count: 30 }, { week: '2026-11-02', accuracy: 0.72, count: 25 }] },
      { component: 'use-of-english', labelEs: 'Use of English', points: [{ week: '2026-10-12', accuracy: 0.5, count: 12 }, { week: '2026-10-19', accuracy: 0.45, count: 10 }, { week: '2026-10-26', accuracy: 0.5, count: 14 }, { week: '2026-11-02', accuracy: 0.52, count: 9 }] },
      { component: 'writing', labelEs: 'Writing', points: [{ week: '2026-11-02', accuracy: 0.62, count: 2 }] },
      { component: 'listening', labelEs: 'Listening', points: [] },
      { component: 'speaking', labelEs: 'Speaking', points: [] },
    ],
  },
  answers: {
    items: [
      { attemptId: 1, questionId: 'rue-p2-001-q1', taskId: 'rue-p2-001', taskTitle: 'The night shift', n: 1, component: 'use-of-english', isCorrect: true, partial: false, answeredAt: Date.UTC(2026, 10, 3, 12) },
      { attemptId: 2, questionId: 'rue-p2-001-q2', taskId: 'rue-p2-001', taskTitle: 'The night shift', n: 2, component: 'use-of-english', isCorrect: false, partial: false, answeredAt: Date.UTC(2026, 10, 3, 12) },
      { attemptId: 3, questionId: 'rue-p4-001-q1', taskId: 'rue-p4-001', taskTitle: 'Reported speech', n: 1, component: 'use-of-english', isCorrect: false, partial: true, answeredAt: Date.UTC(2026, 10, 4, 12) },
    ],
  },
  readiness: {
    status: 'close',
    target: 160,
    estimate: 156,
    estimateSource: 'mixed',
    practiceEstimate: 154,
    mockEstimate: 158,
    trendPerWeek: 1.5,
    projectedAtExam: 161,
    daysToExam: 128,
    examDate: '2027-03-13',
    gap: 4,
    components: [
      { id: 'reading', estimatedScale: 171, gap: -11 },
      { id: 'use-of-english', estimatedScale: 150, gap: 10 },
      { id: 'writing', estimatedScale: null, gap: null },
    ],
    weakest: 'use-of-english',
    messageEs: 'Estás cerca: 156 de 160. A este ritmo llegarías a 161 el día del examen.',
  },
  weekly: {
    weekStart: '2026-10-26',
    weekEnd: '2026-11-01',
    studiedDays: 5,
    frozenDays: 1,
    goalMetDays: 3,
    xp: 1240,
    minutes: 130,
    tasksCompleted: 7,
    vocabReviews: 40,
    errorReviews: 12,
    firstAttempts: { count: 90, accuracy: 0.72 },
    components: [{ id: 'reading', count: 50, accuracy: 0.8 }],
    stickers: 2,
    badges: [{ id: 'streak-7', name: 'Semana redonda', tier: 'silver' }],
    challenges: { completed: 2, total: 3 },
    previous: { xp: 900, minutes: 100, firstAttempts: 70, accuracy: 0.68 },
    headlineEs: 'Semana del 26 de octubre al 1 de noviembre: 5 días de estudio, 1240 XP y 72 % de acierto (+4 puntos).',
  },
  challenges: {
    weekStart: '2026-11-02',
    weekEnd: '2026-11-08',
    daysLeft: 3,
    items: [
      { weekStart: '2026-11-02', slot: 1, kind: 'answers', titleEs: 'Responde 60 preguntas', descriptionEs: 'Cuentan todas las preguntas.', component: null, target: 60, progress: 25, xp: 60, completedAt: null },
      { weekStart: '2026-11-02', slot: 2, kind: 'component_answers', titleEs: 'Responde 30 preguntas de Use of English', descriptionEs: 'En práctica y simulacros.', component: 'use-of-english', target: 30, progress: 30, xp: 60, completedAt: 1700000000000 },
      { weekStart: '2026-11-02', slot: 3, kind: 'goal_days', titleEs: 'Cumple el objetivo diario 4 días', descriptionEs: 'Con 50 XP al día.', component: null, target: 4, progress: 1, xp: 60, completedAt: null },
    ],
  },
  challengeHistory: {
    items: [
      { weekStart: '2026-10-26', completed: 2, total: 3, xp: 120 },
      { weekStart: '2026-10-19', completed: 3, total: 3, xp: 180 },
    ],
  },
};
