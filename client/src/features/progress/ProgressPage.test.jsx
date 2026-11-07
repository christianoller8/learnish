import { configure, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithApp, sample } from '../dashboard/renderWithApp.jsx';
import ProgressPage from './ProgressPage.jsx';

configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

const makeApi = (over = {}) => ({
  getProgressSummary: vi.fn(async () => sample.summary),
  getProgressHistory: vi.fn(async ({ days }) => sample.history(days)),
  getGamification: vi.fn(async () => sample.gamification),
  getProfile: vi.fn(async () => sample.profile),
  getComponentSeries: vi.fn(async () => sample.componentSeries),
  getAnswerStrip: vi.fn(async () => sample.answers),
  getReadiness: vi.fn(async () => sample.readiness),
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

  it('draws the five weekly panels, with a placeholder for the ones without data and a table', async () => {
    const api = makeApi();
    renderWithApp(<ProgressPage />, { api, route: '/progress' });
    const list = await screen.findByRole('list', { name: 'Acierto semanal por componente' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(5);
    expect(within(list).getByRole('img', { name: /^Reading, acierto semanal en el primer intento/ })).toBeInTheDocument();
    expect(within(list).getAllByText('Aún sin datos')).toHaveLength(2);
    expect(api.getComponentSeries).toHaveBeenCalledWith({ days: 30 }, expect.anything());
    await userEvent.click(within(list.parentElement).getByRole('button', { name: 'Ver como tabla' }));
    const table = screen.getByRole('table', { name: 'Acierto semanal por componente' });
    expect(within(table).getAllByRole('row')).toHaveLength(5);
  });

  it('asks the series for the period that is selected', async () => {
    const api = makeApi();
    renderWithApp(<ProgressPage />, { api, route: '/progress' });
    await screen.findByRole('list', { name: 'Acierto semanal por componente' });
    await userEvent.click(screen.getByRole('radio', { name: 'Todo' }));
    await waitFor(() => expect(api.getComponentSeries).toHaveBeenLastCalledWith(undefined, expect.anything()));
  });

  it('shows the answer strip with the result in the height and filters by component', async () => {
    const api = makeApi();
    renderWithApp(<ProgressPage />, { api, route: '/progress' });
    const strip = await screen.findByRole('application', { name: /^Tira de 3 respuestas/ });
    expect(strip.querySelectorAll('i')).toHaveLength(3);
    expect([...strip.querySelectorAll('i')].map((i) => i.style.height)).toEqual(['18px', '12px', '12px']);
    expect(screen.getByText(/33\s%\scorrectas/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Listening' }));
    await waitFor(() => expect(api.getAnswerStrip).toHaveBeenLastCalledWith({ component: 'listening', days: 30, limit: 200 }, expect.anything()));
  });

  it('announces a stripe to screen readers only on keyboard navigation, not on hover', async () => {
    renderWithApp(<ProgressPage />, { api: makeApi(), route: '/progress' });
    const strip = await screen.findByRole('application', { name: /^Tira de 3 respuestas/ });
    const live = strip.parentElement.parentElement.querySelector('[aria-live="polite"]');
    await userEvent.hover(strip.children[0]);
    expect(live.textContent).toBe('');
    strip.focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(live.textContent).not.toBe('');
    await userEvent.hover(strip.children[0]);
    expect(live.textContent).toBe('');
  });

  it('does not announce a stripe when the strip is focused by a pointer click, and resets on blur', async () => {
    renderWithApp(<ProgressPage />, { api: makeApi(), route: '/progress' });
    const strip = await screen.findByRole('application', { name: /^Tira de 3 respuestas/ });
    const live = strip.parentElement.parentElement.querySelector('[aria-live="polite"]');
    await userEvent.click(strip);
    expect(strip).toHaveFocus();
    expect(live.textContent).toBe('');
    await userEvent.keyboard('{ArrowLeft}');
    expect(live.textContent).not.toBe('');
    await userEvent.tab();
    expect(live.textContent).toBe('');
  });

  it('shows the readiness card with its status, the label of estimate and the weakest component', async () => {
    renderWithApp(<ProgressPage />, { api: makeApi(), route: '/progress' });
    expect(await screen.findByText('Estás cerca')).toBeInTheDocument();
    expect(screen.getByText('Estimación orientativa. No es una nota oficial.')).toBeInTheDocument();
    expect(screen.getByText('+1,5 puntos por semana')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Distancia al objetivo por componente' });
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual([expect.stringContaining('Use of English'), expect.stringContaining('Reading')]);
    expect(screen.getByRole('link', { name: 'Ver dónde reforzar Use of English' })).toHaveAttribute('href', '#/progress?component=use-of-english');
  });

  it('asks for more data when there is not enough to estimate', async () => {
    const empty = { ...sample.readiness, status: 'insufficient-data', estimate: null, gap: null, projectedAtExam: null, trendPerWeek: null, components: [], weakest: null, messageEs: 'Aún no hay datos suficientes.' };
    renderWithApp(<ProgressPage />, { api: makeApi({ getReadiness: vi.fn(async () => empty) }), route: '/progress' });
    expect(await screen.findByText('Aún no hay datos suficientes.')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Ver simulacros' }).length).toBeGreaterThanOrEqual(1);
  });

  it('refetches the readiness when the target changes in the profile', async () => {
    const api = makeApi();
    const view = renderWithApp(<ProgressPage />, { api, route: '/progress' });
    await screen.findByText('Estás cerca');
    expect(api.getReadiness).toHaveBeenCalledTimes(1);
    api.getProfile.mockResolvedValue({ ...sample.profile, targetScale: 173 });
    api.getReadiness.mockResolvedValue({ ...sample.readiness, target: 173, status: 'behind', gap: 17, messageEs: 'Te faltan 17 puntos.' });
    await view.queryClient.invalidateQueries({ queryKey: ['profile'] });
    await waitFor(() => expect(screen.getByText('Te faltan 17 puntos.')).toBeInTheDocument());
  });

  it('charts the estimated scale of the mocks and says how it changed since the first one', async () => {
    const mocks = [
      { sessionId: 1, examId: 'mock-1', examTitle: 'Mock 1', finishedAt: Date.UTC(2026, 9, 20, 12), overall: 150, partialScale: null, grade: null, components: { reading: { raw: 20, max: 30, scale: 152 } } },
      { sessionId: 2, examId: 'mock-2', examTitle: 'Mock 2', finishedAt: Date.UTC(2026, 10, 1, 12), overall: 156, partialScale: null, grade: null, components: { reading: { raw: 24, max: 30, scale: 160 } } },
    ];
    renderWithApp(<ProgressPage />, { api: makeApi({ getProgressSummary: vi.fn(async () => ({ ...sample.summary, mocks })) }), route: '/progress' });
    expect(await screen.findByRole('heading', { name: 'Tu nota estimada sube 6 puntos desde el primer simulacro' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Nota estimada de cada simulacro: .*150.*156/ })).toBeInTheDocument();
    expect(screen.getByText('Estimación')).toBeInTheDocument();
    expect(screen.getByText('B2 grado B')).toBeInTheDocument();
    const section = screen.getByRole('region', { name: 'Simulacros' });
    await userEvent.click(within(section).getByRole('button', { name: 'Ver como tabla' }));
    const table = screen.getByRole('table', { name: 'Nota estimada por simulacro' });
    expect(within(table).getByRole('rowheader', { name: 'Mock 2' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: 'Ver por componente' }));
    expect(screen.getByRole('list', { name: 'Componentes' })).toBeInTheDocument();
  });

  it('flags a partial mock and asks for another one when there is a single point', async () => {
    const mocks = [{ sessionId: 1, examId: 'mock-1', examTitle: 'Mock 1', finishedAt: Date.UTC(2026, 10, 1, 12), overall: null, partialScale: 148, grade: null, components: {} }];
    renderWithApp(<ProgressPage />, { api: makeApi({ getProgressSummary: vi.fn(async () => ({ ...sample.summary, mocks })) }), route: '/progress' });
    expect(await screen.findByRole('heading', { name: 'Haz otro simulacro para ver tu tendencia' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /148 \(parcial\)/ })).toBeInTheDocument();
    expect(screen.getByText(/Punto hueco: simulacro parcial/)).toBeInTheDocument();
  });

  it('shows an error banner for the summary', async () => {
    renderWithApp(<ProgressPage />, { api: makeApi({ getProgressSummary: vi.fn(async () => { throw new Error('x'); }) }), route: '/progress' });
    expect(await screen.findByText('No he podido cargar tu progreso')).toBeInTheDocument();
  });
});
