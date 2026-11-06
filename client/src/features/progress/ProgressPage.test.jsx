import { configure, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithApp, sample } from '../dashboard/renderWithApp.jsx';
import ProgressPage from './ProgressPage.jsx';

configure({ asyncUtilTimeout: 5000 });

const makeApi = (over = {}) => ({
  getProgressSummary: vi.fn(async () => sample.summary),
  getProgressHistory: vi.fn(async ({ days }) => sample.history(days)),
  getGamification: vi.fn(async () => sample.gamification),
  ...over,
});

describe('ProgressPage', () => {
  it('shows the five components with their estimated scale and the type table', async () => {
    renderWithApp(<ProgressPage />, { api: makeApi(), route: '/progress' });
    expect(await screen.findByRole('heading', { name: 'Cinco componentes' })).toBeInTheDocument();
    expect(await screen.findByText('≈ 171')).toBeInTheDocument();
    expect(screen.getByText('Rúbrica 3,1 de 5')).toBeInTheDocument();
    expect(screen.getAllByText('Sin datos todavía').length).toBeGreaterThanOrEqual(2);
    const table = await screen.findByRole('table', { name: 'Acierto por tipo de tarea' });
    expect(within(table).getByRole('rowheader', { name: /Parte 4, Transformaciones/ })).toBeInTheDocument();
    expect(within(table).getByText('Prioridad')).toBeInTheDocument();
    expect(within(table).getAllByRole('link', { name: /Practicar/ })).toHaveLength(2);
  });

  it('asks the server for the selected period', async () => {
    const api = makeApi();
    renderWithApp(<ProgressPage />, { api, route: '/progress' });
    await screen.findByText('≈ 171');
    expect(api.getProgressSummary).toHaveBeenLastCalledWith({ days: 30 }, expect.anything());
    await userEvent.click(screen.getByRole('radio', { name: '90 días' }));
    await waitFor(() => expect(api.getProgressSummary).toHaveBeenLastCalledWith({ days: 90 }, expect.anything()));
    await userEvent.click(screen.getByRole('radio', { name: 'Todo' }));
    await waitFor(() => expect(api.getProgressSummary).toHaveBeenLastCalledWith(undefined, expect.anything()));
  });

  it('writes the trend as the chart title', async () => {
    renderWithApp(<ProgressPage />, { api: makeApi(), route: '/progress' });
    expect(await screen.findByRole('heading', { name: /Tu acierto (sube|baja|se mantiene)|Aún no hay datos para ver tu tendencia/ })).toBeInTheDocument();
  });

  it('filters the type table by component from ?component=', async () => {
    renderWithApp(<ProgressPage />, { api: makeApi(), route: '/progress?component=reading' });
    expect(await screen.findByText(/Mostrando solo Reading/)).toBeInTheDocument();
    expect(screen.queryByRole('rowheader', { name: /Parte 4, Transformaciones/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Quitar filtro' }));
    expect(await screen.findByRole('rowheader', { name: /Parte 4, Transformaciones/ })).toBeInTheDocument();
  });

  it('shows the empty state before any answer', async () => {
    const empty = { ...sample.summary, totals: { ...sample.summary.totals, firstAttempts: 0, reviewAnswers: 0 } };
    renderWithApp(<ProgressPage />, { api: makeApi({ getProgressSummary: vi.fn(async () => empty) }), route: '/progress' });
    expect(await screen.findByText('Aún no hay datos')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Empezar el plan de hoy' })).toBeInTheDocument();
  });

  it('lists mock exams with the estimated band', async () => {
    const withMocks = { ...sample.summary, mocks: [{ sessionId: 1, examId: 'mock-1', finishedAt: Date.UTC(2026, 10, 1, 12), overall: 168, components: {} }] };
    renderWithApp(<ProgressPage />, { api: makeApi({ getProgressSummary: vi.fn(async () => withMocks) }), route: '/progress' });
    // 171 (Reading) and 168 (the mock) both fall in B2, grado B.
    await waitFor(() => expect(screen.getAllByText('B2, grado B')).toHaveLength(2));
    expect(screen.getByText(/Estimación orientativa en la escala 122 a 190/)).toBeInTheDocument();
  });

  it('shows an error banner for the summary', async () => {
    renderWithApp(<ProgressPage />, { api: makeApi({ getProgressSummary: vi.fn(async () => { throw new Error('x'); }) }), route: '/progress' });
    expect(await screen.findByText('No he podido cargar tu progreso')).toBeInTheDocument();
  });
});
