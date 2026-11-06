import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithApp, sample } from '../dashboard/renderWithApp.jsx';
import PlanPage from './PlanPage.jsx';

const baseApi = () => ({
  getTodayPlan: vi.fn(async () => sample.plan),
  getAlbum: vi.fn(async () => sample.album),
  regenerateTodayPlan: vi.fn(async () => ({ ...sample.plan, items: sample.plan.items.slice(0, 1) })),
});

describe('PlanPage', () => {
  it('lists the items with totals, progress and the reason behind each one', async () => {
    renderWithApp(<PlanPage />, { api: baseApi() });
    expect(await screen.findByText('Practica Use of English, parte 2')).toBeInTheDocument();
    expect(screen.getByText(/3 tareas, 16 min, ≈ 90 XP/)).toBeInTheDocument();
    expect(screen.getByText('2 de 6')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Repasa vocabulario.*Hecho/ })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Use of English es tu componente más bajo.')).toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'Empezar el plan de hoy' })).toHaveAttribute('href', '#/practice/task/rue-p2-001');
  });

  it('regenerates the plan and replaces the list', async () => {
    const api = baseApi();
    renderWithApp(<PlanPage />, { api });
    await screen.findByText('Repasa errores');
    await userEvent.click(screen.getByRole('button', { name: 'Regenerar plan' }));
    await waitFor(() => expect(screen.queryByText('Repasa errores')).not.toBeInTheDocument());
    expect(api.regenerateTodayPlan).toHaveBeenCalledTimes(1);
  });

  it('shows an empty state when there is nothing to do', async () => {
    const api = { ...baseApi(), getTodayPlan: vi.fn(async () => ({ ...sample.plan, items: [] })) };
    renderWithApp(<PlanPage />, { api });
    expect(await screen.findByText('Hoy no hay tareas pendientes')).toBeInTheDocument();
  });

  it('shows an error banner with a retry button', async () => {
    const api = { ...baseApi(), getTodayPlan: vi.fn(async () => { throw new Error('boom'); }) };
    renderWithApp(<PlanPage />, { api });
    expect(await screen.findByText('No he podido cargar el plan')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });
});
