import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithApp } from '../practice/testUtils.jsx';
import HistoryPage from './HistoryPage.jsx';

const scores = (a, b, c, d) => ({ grammar: { score: a }, vocabulary: { score: b }, organisation: { score: c }, content: { score: d } });
const sub = (id, submittedAt, extra = {}) => ({ id, taskId: 'w-essay-1', status: 'submitted', wordCount: 170, submittedAt, selfTotal: null, ai: { status: 'none', feedback: null }, ...extra });

function makeApi(items) {
  return {
    listWritingSubmissions: vi.fn(async () => ({ items })),
    getTask: vi.fn(async () => ({ task: { id: 'w-essay-1', title: 'Learning online' }, progress: null })),
  };
}

const day = (d) => new Date(2026, 10, d, 12).getTime();

describe('HistoryPage', () => {
  it('shows two points, the difference since the first delivery and a row per delivery', async () => {
    const api = makeApi([sub(1, day(1), { selfTotal: 11 }), sub(2, day(5), { selfTotal: 14 })]);
    renderWithApp(<HistoryPage />, { api, path: '/writing/task/w-essay-1/history' });
    expect((await screen.findAllByText(/\+3 desde la primera/)).length).toBeGreaterThan(0);
    const chart = screen.getByRole('img', { name: /Evolución de la nota de 0 a 20/ });
    expect(chart.getAttribute('aria-labelledby')).toBeTruthy();
    expect(within(chart).getAllByText(/Autoevaluación: \d+ de 20/)).toHaveLength(2);
    expect(await screen.findByText('Learning online')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '2 entregas' })).toBeInTheDocument();
    const links = screen.getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('#/writing/submission/'));
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['#/writing/submission/2', '#/writing/submission/1']);
  });

  it('draws the AI score as a second series when it is done', async () => {
    const api = makeApi([sub(1, day(1), { selfTotal: 11, ai: { status: 'done', feedback: { scores: scores(3, 3, 3, 3) } } }), sub(2, day(5), { selfTotal: 14, ai: { status: 'done', feedback: { scores: scores(4, 4, 3, 4) } } })]);
    renderWithApp(<HistoryPage />, { api, path: '/writing/task/w-essay-1/history' });
    expect((await screen.findAllByText(/Nota de la IA: de 12 a 15/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Nota de la IA').length).toBeGreaterThan(0);
  });

  it('swaps the chart for the equivalent table', async () => {
    const api = makeApi([sub(1, day(1), { selfTotal: 11 }), sub(2, day(5), { selfTotal: 14 })]);
    renderWithApp(<HistoryPage />, { api, path: '/writing/task/w-essay-1/history' });
    await userEvent.click(await screen.findByRole('button', { name: 'Ver como tabla' }));
    const table = screen.getByRole('table', { name: 'Notas por entrega' });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(table).getByText('11')).toBeInTheDocument();
    expect(within(table).getByText('14')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Evolución/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ver gráfica' }));
    expect(screen.getByRole('img', { name: /Evolución/ })).toBeInTheDocument();
  });

  it('with one delivery draws the point and invites to write another version', async () => {
    const api = makeApi([sub(1, day(1), { selfTotal: 11 })]);
    renderWithApp(<HistoryPage />, { api, path: '/writing/task/w-essay-1/history' });
    expect(await screen.findByText('Entrega otra versión para ver tu evolución.')).toBeInTheDocument();
    expect(screen.getAllByText(/Autoevaluación: 11 de 20/)).toHaveLength(1);
  });

  it('ignores drafts and explains when nothing was delivered', async () => {
    const api = makeApi([sub(1, day(1), { status: 'draft' })]);
    renderWithApp(<HistoryPage />, { api, path: '/writing/task/w-essay-1/history' });
    expect(await screen.findByText('Aún no has entregado esta tarea')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Escribirla' })).toHaveAttribute('href', '#/writing/task/w-essay-1');
  });
});
