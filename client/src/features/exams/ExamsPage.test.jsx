import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithApp } from '../practice/testUtils.jsx';
import ExamsPage from './ExamsPage.jsx';

const papers = [
  { paper: 'rue', minutes: 75 },
  { paper: 'writing', minutes: 80 },
  { paper: 'listening', minutes: 40 },
  { paper: 'speaking', minutes: 14 },
];

const makeApi = (items, overrides = {}) => ({
  listExams: vi.fn(async () => ({ items })),
  listExamSessions: vi.fn(async () => ({ items: [] })),
  getExamSession: vi.fn(async () => ({
    session: { id: 7, currentPaper: 'listening', papers: [{ paper: 'listening', timer: { remainingMs: 31 * 60_000 + 10_000 } }] },
  })),
  createExamSession: vi.fn(async () => ({ session: { id: 11 } })),
  ...overrides,
});

describe('ExamsPage', () => {
  it('lists the exams with the minutes of each paper and starts in exam mode by default', async () => {
    const api = makeApi([{ id: 'mock-1', title: 'Simulacro completo 1', papers, inProgressSessionId: null, completedCount: 0, bestOverall: null }]);
    renderWithApp(<ExamsPage />, { api, path: '/exams' });
    expect(await screen.findByRole('heading', { name: 'Simulacro completo 1' })).toBeInTheDocument();
    expect(screen.getByText('75 min')).toBeInTheDocument();
    expect(screen.getByText('Mejor nota: —')).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Empezar' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('radio', { name: /Modo examen/ })).toHaveAttribute('aria-checked', 'true');
    expect(within(dialog).getByText(/3 h 29 min/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Empezar' }));
    await waitFor(() => expect(api.createExamSession).toHaveBeenCalledWith({ examId: 'mock-1', allowPause: false }));
    await waitFor(() => expect(window.location.hash).toBe('#/exams/session/11'));
  });

  it('starts in practice mode when chosen', async () => {
    const api = makeApi([{ id: 'mock-1', title: 'Simulacro completo 1', papers, inProgressSessionId: null, completedCount: 1, bestOverall: 168 }]);
    renderWithApp(<ExamsPage />, { api, path: '/exams' });
    const user = userEvent.setup();
    expect(await screen.findByText(/Mejor nota:/)).toHaveTextContent('168');
    await user.click(screen.getByRole('button', { name: 'Repetir' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: /Modo práctica/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Empezar' }));
    await waitFor(() => expect(api.createExamSession).toHaveBeenCalledWith({ examId: 'mock-1', allowPause: true }));
  });

  it('offers to resume a session in progress with its paper and time left', async () => {
    const api = makeApi([{ id: 'mock-1', title: 'Simulacro completo 1', papers, inProgressSessionId: 7, completedCount: 0, bestOverall: null }]);
    renderWithApp(<ExamsPage />, { api, path: '/exams' });
    expect(await screen.findByRole('link', { name: 'Reanudar' })).toHaveAttribute('href', '#/exams/session/7');
    expect(await screen.findByText(/Listening, 31:10 restantes/)).toBeInTheDocument();
  });

  it('shows past results with a link to each report', async () => {
    const api = makeApi([{ id: 'mock-1', title: 'Simulacro completo 1', papers, inProgressSessionId: null, completedCount: 1, bestOverall: 168 }], {
      listExamSessions: vi.fn(async () => ({ items: [{ id: 3, examId: 'mock-1', startedAt: new Date('2026-10-01T10:00:00').getTime(), finishedAt: new Date('2026-10-01T14:00:00').getTime(), overall: { scale: 168, partial: false } }] })),
    });
    renderWithApp(<ExamsPage />, { api, path: '/exams' });
    const link = await screen.findByRole('link', { name: /168/ });
    expect(link).toHaveAttribute('href', '#/exams/session/3/report');
  });
});
