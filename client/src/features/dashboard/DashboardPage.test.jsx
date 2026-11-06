import { configure, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import DashboardPage from './DashboardPage.jsx';
import { renderWithApp, sample } from './renderWithApp.jsx';

// The first render pays for module transforms; give async queries room.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

const makeApi = (over = {}) => ({
  getProfile: vi.fn(async () => sample.profile),
  getTodayPlan: vi.fn(async () => sample.plan),
  getAlbum: vi.fn(async () => sample.album),
  getReviewSummary: vi.fn(async () => sample.review),
  getProgressSummary: vi.fn(async () => sample.summary),
  getProgressHistory: vi.fn(async () => sample.history(14)),
  getGamification: vi.fn(async () => sample.gamification),
  getReadiness: vi.fn(async () => sample.readiness),
  getWeeklySummary: vi.fn(async () => sample.weekly),
  getWeekChallenges: vi.fn(async () => sample.challenges),
  updateProfile: vi.fn(async (patch) => ({ ...sample.profile, ...patch })),
  regenerateTodayPlan: vi.fn(async () => sample.plan),
  ...over,
});

describe('DashboardPage', () => {
  it('shows the countdown, the lead, the date line and the two main actions', async () => {
    renderWithApp(<DashboardPage />, { api: makeApi() });
    expect(await screen.findByRole('heading', { level: 1, name: 'Faltan 128 días.' })).toBeInTheDocument();
    expect(screen.getByText('Hoy toca reforzar Use of English. Tu plan dura 15 minutos.')).toBeInTheDocument();
    expect(screen.getByText(/Examen el sábado, 13 de marzo de 2027/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Empezar el plan de hoy' })).toHaveAttribute('href', '#/practice/task/rue-p2-001');
    expect(screen.getByRole('link', { name: 'Repasar 6 errores' })).toHaveAttribute('href', '#/review/errors/play?return=%2F');
  });

  it('renders the plan, the goal with its streak and the week dots', async () => {
    renderWithApp(<DashboardPage />, { api: makeApi() });
    const plan = await screen.findByRole('list', { name: 'Tareas de hoy' });
    expect(within(plan).getAllByRole('listitem')).toHaveLength(3);
    expect(within(plan).getByRole('link', { name: /Repasa vocabulario.*Hecho/ })).toBeInTheDocument();
    const goal = await screen.findByRole('complementary', { name: 'Objetivo de hoy y racha' });
    expect(within(goal).getByRole('progressbar', { name: 'Objetivo diario' })).toHaveAttribute('aria-valuenow', '70');
    expect(within(goal).getByText('Racha de 3 días')).toBeInTheDocument();
    expect(within(goal).getByText('Te faltan 15 XP para cumplir el objetivo.')).toBeInTheDocument();
    expect(within(goal).getAllByRole('listitem')).toHaveLength(7);
  });

  it('lists the five component rings with the focus priority and empty rings without a fake zero', async () => {
    renderWithApp(<DashboardPage />, { api: makeApi() });
    expect(await screen.findByRole('img', { name: 'Reading: 72 por ciento' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Listening: sin datos' })).toBeInTheDocument();
    expect(screen.getByText('Rúbrica 3,1 de 5')).toBeInTheDocument();
    expect(screen.getByText('Prioridad')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Reading/ })).toHaveAttribute('href', '#/progress?component=reading');
  });

  it('shows the album strip with the recent sticker and the slot of the plan task', async () => {
    renderWithApp(<DashboardPage />, { api: makeApi() });
    const strip = await screen.findByRole('list', { name: 'Últimos cromos y los siguientes del plan' });
    expect(within(strip).getByRole('link', { name: /Cromo 1/ })).toHaveAttribute('href', '#/achievements?page=rue.p1');
    expect(within(strip).getByRole('link', { name: 'Cromo 2, por conseguir: está en el plan de hoy' })).toBeInTheDocument();
    expect(screen.getByText(/de 3 cromos/)).toBeInTheDocument();
  });

  it('points to the weakest task type', async () => {
    renderWithApp(<DashboardPage />, { api: makeApi() });
    const link = await screen.findByRole('link', { name: 'Practicar Parte 4' });
    expect(link).toHaveAttribute('href', '#/practice/type/rue.p4');
    expect(screen.getByText(/baja tu media: 38\s%/)).toBeInTheDocument();
  });

  it('asks for the exam date when there is none, and rejects a past date', async () => {
    const api = makeApi({ getProfile: vi.fn(async () => ({ ...sample.profile, examDate: null })), getTodayPlan: vi.fn(async () => ({ ...sample.plan, phase: 'no-date', daysToExam: null })) });
    renderWithApp(<DashboardPage />, { api });
    expect(await screen.findByRole('heading', { level: 1, name: '¿Cuándo es tu examen?' })).toBeInTheDocument();
    const input = screen.getByLabelText('Fecha del examen');
    await userEvent.type(input, '2026-11-01');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar fecha' }));
    expect(await screen.findByText('Esa fecha ya ha pasado. Elige una a partir de mañana.')).toBeInTheDocument();
    expect(api.updateProfile).not.toHaveBeenCalled();
    await userEvent.clear(input);
    await userEvent.type(input, '2027-03-13');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar fecha' }));
    await waitFor(() => expect(api.updateProfile).toHaveBeenCalledWith({ examDate: '2027-03-13' }));
  });

  it('summarises whether you reach the target and links to Progreso', async () => {
    renderWithApp(<DashboardPage />, { api: makeApi() });
    const chip = await screen.findByRole('link', { name: /¿Llegas al B2\? Estás cerca: 156 de 160/ });
    expect(chip).toHaveAttribute('href', '#/progress');
    expect(chip).toHaveAccessibleName(/Estimación orientativa/);
  });

  it('shows nothing for the readiness hint when it cannot be calculated', async () => {
    const api = makeApi({ getReadiness: vi.fn(async () => { throw new Error('x'); }) });
    renderWithApp(<DashboardPage />, { api });
    await screen.findByRole('heading', { level: 1, name: 'Faltan 128 días.' });
    expect(screen.queryByText(/¿Llegas al/)).not.toBeInTheDocument();
  });

  it('shows the streak freezes: a protected day and the stock line', async () => {
    renderWithApp(<DashboardPage />, { api: makeApi() });
    const goal = await screen.findByRole('complementary', { name: 'Objetivo de hoy y racha' });
    expect(await within(goal).findByText('Protectores: 1 de 2. El siguiente, al llegar a 14 días.')).toBeInTheDocument();
    expect(within(goal).getByText(/Protegido: un protector de racha cubrió este día/)).toBeInTheDocument();
    expect(goal.querySelector('[title="Protegido"]')).not.toBeNull();
  });

  it('shows last week once and remembers that it was understood', async () => {
    const api = makeApi();
    renderWithApp(<DashboardPage />, { api });
    const card = await screen.findByRole('region', { name: 'Tu semana pasada' });
    expect(within(card).getByText(/Semana del 26 de octubre al 1 de noviembre/)).toBeInTheDocument();
    expect(within(card).getByText('+4 puntos')).toBeInTheDocument();
    expect(within(card).getByText('1 día protegido')).toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: 'Entendido' }));
    await waitFor(() => expect(api.updateProfile).toHaveBeenCalledWith({ weeklySeenWeek: '2026-10-26' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Tu semana pasada' })).not.toBeInTheDocument());
  });

  it('hides the weekly summary when that week was already acknowledged or empty', async () => {
    const seen = { ...sample.profile, weeklySeenWeek: '2026-10-26' };
    const { unmount } = renderWithApp(<DashboardPage />, { api: makeApi({ getProfile: vi.fn(async () => seen) }) });
    await screen.findByRole('heading', { level: 1, name: 'Faltan 128 días.' });
    expect(screen.queryByRole('region', { name: 'Tu semana pasada' })).not.toBeInTheDocument();
    unmount();
    renderWithApp(<DashboardPage />, { api: makeApi({ getWeeklySummary: vi.fn(async () => ({ ...sample.weekly, studiedDays: 0 })) }) });
    await screen.findByRole('heading', { level: 1, name: 'Faltan 128 días.' });
    expect(screen.queryByRole('region', { name: 'Tu semana pasada' })).not.toBeInTheDocument();
  });

  it('lists the three weekly challenges with their progress, state and the days left', async () => {
    renderWithApp(<DashboardPage />, { api: makeApi() });
    const section = await screen.findByRole('region', { name: 'Retos de la semana' });
    expect(await within(section).findByText('Quedan 3 días')).toBeInTheDocument();
    const items = within(within(section).getByRole('list', { name: 'Retos de la semana' })).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(within(items[0]).getByRole('progressbar', { name: 'Responde 60 preguntas' })).toHaveAttribute('aria-valuetext', '25 de 60');
    expect(within(items[1]).getByText('(superado)')).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'Ver todos los retos' })).toHaveAttribute('href', '#/achievements?tab=challenges');
    expect(section).toHaveAttribute('data-tour', 'home-challenges');
  });

  it('marks the plan as a tour target', async () => {
    renderWithApp(<DashboardPage />, { api: makeApi() });
    const plan = await screen.findByRole('list', { name: 'Tareas de hoy' });
    expect(plan.closest('[data-tour="home-plan"]')).not.toBeNull();
  });

  it('keeps working when one block fails: the others still render', async () => {
    const api = makeApi({ getAlbum: vi.fn(async () => { throw new Error('boom'); }) });
    renderWithApp(<DashboardPage />, { api });
    expect(await screen.findByText('No he podido cargar el álbum')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'Faltan 128 días.' })).toBeInTheDocument();
  });

  it('offers the activity chart as a table', async () => {
    renderWithApp(<DashboardPage />, { api: makeApi() });
    const toggle = await screen.findByRole('button', { name: 'Ver como tabla' });
    await userEvent.click(toggle);
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(15);
    expect(screen.getAllByText(/Has cumplido el objetivo/).length).toBeGreaterThan(0);
  });
});
