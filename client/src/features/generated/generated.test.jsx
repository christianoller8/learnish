import { configure, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api/errors.js';
import { renderWithApp } from '../dashboard/renderWithApp.jsx';
import GeneratePage from './GeneratePage.jsx';
import GeneratedListPage from './GeneratedListPage.jsx';

configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

const progress = { sessions: 0, completedSessions: 0, bestScore: null, bestMax: null, lastAt: null };
const task = (over = {}) => ({
  id: 'rue-p2-ai-0001',
  type: 'rue.p2',
  title: 'A day at the market',
  difficulty: 2,
  topic: 'mercados',
  status: 'active',
  questionCount: 8,
  createdAt: Date.UTC(2026, 10, 3, 12),
  model: 'claude-opus-5-5',
  warnings: [],
  flagNote: null,
  progress,
  ...over,
});
const usage = { usedToday: 2, dailyLimit: 5 };

describe('GeneratedListPage', () => {
  it('lists the tasks with their state, score and the actions', async () => {
    const items = [task(), task({ id: 'rue-p5-ai-0002', type: 'rue.p5', title: 'The long walk', status: 'flagged', flagNote: 'La clave 3 es dudosa', progress: { sessions: 2, completedSessions: 1, bestScore: 5, bestMax: 6, lastAt: 1 }, warnings: ['Texto corto'] })];
    renderWithApp(<GeneratedListPage />, { api: { listGeneratedTasks: vi.fn(async () => ({ items, usage })) }, route: '/practice/generated' });
    const list = await screen.findByRole('list', { name: 'Ejercicios generados' });
    const [first, second] = within(list).getAllByRole('article');
    expect(within(first).getByText('Generado por IA · sin revisar')).toBeInTheDocument();
    expect(within(first).getByText('Sin jugar')).toBeInTheDocument();
    expect(within(first).getByRole('link', { name: /Jugar/ })).toHaveAttribute('href', '#/practice/task/rue-p2-ai-0001');
    expect(within(second).getByText('Marcado')).toBeInTheDocument();
    expect(within(second).getByText('Mejor nota: 5 de 6')).toBeInTheDocument();
    expect(within(second).getByText('Tu nota: La clave 3 es dudosa')).toBeInTheDocument();
    expect(within(second).getByText('1 aviso del validador')).toBeInTheDocument();
    expect(within(second).getByRole('button', { name: /Desmarcar/ })).toBeInTheDocument();
    expect(screen.getByText('≈ 0,05–0,30 US$ · te quedan 3 hoy')).toBeInTheDocument();
  });

  it('flags and unflags a task', async () => {
    const api = { listGeneratedTasks: vi.fn(async () => ({ items: [task()], usage })), updateGeneratedTask: vi.fn(async () => ({ task: task({ status: 'flagged' }) })) };
    renderWithApp(<GeneratedListPage />, { api, route: '/practice/generated' });
    await userEvent.click(await screen.findByRole('button', { name: /^Marcar/ }));
    await waitFor(() => expect(api.updateGeneratedTask).toHaveBeenCalledWith('rue-p2-ai-0001', { status: 'flagged' }));
  });

  it('asks for confirmation before deleting', async () => {
    const api = { listGeneratedTasks: vi.fn(async () => ({ items: [task()], usage })), deleteGeneratedTask: vi.fn(async () => undefined) };
    renderWithApp(<GeneratedListPage />, { api, route: '/practice/generated' });
    await userEvent.click(await screen.findByRole('button', { name: /^Borrar/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('¿Borrar este ejercicio?')).toBeInTheDocument();
    expect(api.deleteGeneratedTask).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(api.deleteGeneratedTask).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await userEvent.click(screen.getAllByRole('button', { hidden: true }).find((b) => b.textContent.startsWith('Borrar')));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Borrar ejercicio' }));
    await waitFor(() => expect(api.deleteGeneratedTask).toHaveBeenCalledWith('rue-p2-ai-0001'));
  });

  it('filters by state through the API', async () => {
    const api = { listGeneratedTasks: vi.fn(async () => ({ items: [task()], usage })) };
    renderWithApp(<GeneratedListPage />, { api, route: '/practice/generated' });
    await screen.findByRole('list', { name: 'Ejercicios generados' });
    await userEvent.click(screen.getByRole('radio', { name: 'Marcados' }));
    await waitFor(() => expect(api.listGeneratedTasks).toHaveBeenLastCalledWith({ status: 'flagged' }, expect.anything()));
  });

  it('offers to generate the first one when the list is empty', async () => {
    renderWithApp(<GeneratedListPage />, { api: { listGeneratedTasks: vi.fn(async () => ({ items: [], usage })) }, route: '/practice/generated' });
    expect(await screen.findByText('Aún no has generado ejercicios')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Generar el primero' })).toHaveAttribute('href', '#/practice/generated/new');
  });

  it('disables generating when today is used up and reports a load error', async () => {
    const { unmount } = renderWithApp(<GeneratedListPage />, { api: { listGeneratedTasks: vi.fn(async () => ({ items: [task()], usage: { usedToday: 5, dailyLimit: 5 } })) }, route: '/practice/generated' });
    expect(await screen.findByText('Has generado los 5 de hoy. Vuelve mañana.')).toBeInTheDocument();
    unmount();
    renderWithApp(<GeneratedListPage />, { api: { listGeneratedTasks: vi.fn(async () => { throw new Error('x'); }) }, route: '/practice/generated' });
    expect(await screen.findByText('No he podido cargar tus ejercicios')).toBeInTheDocument();
  });
});

describe('GeneratePage', () => {
  const api = (over = {}) => ({ listGeneratedTasks: vi.fn(async () => ({ items: [], usage })), generateTask: vi.fn(async () => ({ task: task() })), ...over });

  it('sends the chosen part, difficulty and topic and opens the new task', async () => {
    const a = api();
    const view = renderWithApp(<GeneratePage />, { api: a, route: '/practice/generated/new' });
    expect(await screen.findByText('≈ 0,05–0,30 US$ · te quedan 3 hoy')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: /Parte 4 · Transformaciones/ }));
    await userEvent.click(screen.getByRole('radio', { name: 'B2+' }));
    await userEvent.type(screen.getByLabelText('Tema (opcional)'), '  viajes en tren ');
    await userEvent.click(screen.getByRole('button', { name: 'Generar ejercicio' }));
    await waitFor(() => expect(a.generateTask).toHaveBeenCalledWith({ type: 'rue.p4', difficulty: 3, topic: 'viajes en tren' }));
    await waitFor(() => expect(view.currentPath()).toBe('/practice/task/rue-p2-ai-0001'));
  });

  it('shows the waiting state while Claude writes', async () => {
    const a = api({ generateTask: vi.fn(() => new Promise(() => {})) });
    renderWithApp(<GeneratePage />, { api: a, route: '/practice/generated/new' });
    await userEvent.click(await screen.findByRole('button', { name: 'Generar ejercicio' }));
    const status = await screen.findByRole('status');
    expect(within(status).getByText('Claude está escribiendo tu ejercicio…')).toBeInTheDocument();
    expect(within(status).getByText(/hasta 2 minutos/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generando…' })).toBeDisabled();
  });

  it('limits the topic field to the same 60 characters the hint and the server use', async () => {
    renderWithApp(<GeneratePage />, { api: api(), route: '/practice/generated/new' });
    const field = await screen.findByLabelText('Tema (opcional)');
    expect(field).toHaveAttribute('maxlength', '60');
    await userEvent.type(field, 'x'.repeat(70));
    expect(field).toHaveValue('x'.repeat(60));
  });

  it('rejects a topic that is too long without calling the server', async () => {
    const a = api();
    renderWithApp(<GeneratePage />, { api: a, route: '/practice/generated/new' });
    const field = await screen.findByLabelText('Tema (opcional)');
    fireEvent.change(field, { target: { value: 'x'.repeat(61) } }); // maxLength does not stop programmatic values
    await userEvent.click(screen.getByRole('button', { name: 'Generar ejercicio' }));
    expect(await screen.findByText('El tema admite como máximo 60 caracteres.')).toBeInTheDocument();
    expect(a.generateTask).not.toHaveBeenCalled();
  });

  it('sends you to Settings when the key is missing', async () => {
    const a = api({ generateTask: vi.fn(async () => { throw new ApiError(409, 'AI_KEY_MISSING', 'Falta la clave.'); }) });
    renderWithApp(<GeneratePage />, { api: a, route: '/practice/generated/new' });
    await userEvent.click(await screen.findByRole('button', { name: 'Generar ejercicio' }));
    expect(await screen.findByText('Para generar ejercicios, añade tu clave en Ajustes.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a Ajustes' })).toHaveAttribute('href', '#/settings');
  });

  it('lists the validator issues of an invalid draft', async () => {
    const a = api({ generateTask: vi.fn(async () => { throw new ApiError(502, 'AI_BAD_RESPONSE', 'Respuesta no válida.', { issues: ['Falta una respuesta', 'Hueco repetido'] }); }) });
    renderWithApp(<GeneratePage />, { api: a, route: '/practice/generated/new' });
    await userEvent.click(await screen.findByRole('button', { name: 'Generar ejercicio' }));
    expect(await screen.findByText('Claude no ha escrito un ejercicio válido. Prueba otra vez.')).toBeInTheDocument();
    expect(screen.getByText('Hueco repetido')).toBeInTheDocument();
  });

  it('blocks the button when today is used up', async () => {
    const a = api({ listGeneratedTasks: vi.fn(async () => ({ items: [], usage: { usedToday: 5, dailyLimit: 5 } })) });
    renderWithApp(<GeneratePage />, { api: a, route: '/practice/generated/new' });
    expect(await screen.findByText('Has generado los 5 de hoy. Vuelve mañana.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generar ejercicio' })).toBeDisabled();
  });
});
