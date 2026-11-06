import { configure, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithApp, sample } from '../dashboard/renderWithApp.jsx';
import ReviewPage from './ReviewPage.jsx';

configure({ asyncUtilTimeout: 5000 });

describe('ReviewPage', () => {
  it('shows what is due and links to both sessions', async () => {
    renderWithApp(<ReviewPage />, { api: { getReviewSummary: vi.fn(async () => sample.review) } });
    expect(await screen.findByRole('link', { name: 'Empezar errores' })).toHaveAttribute('href', '#/review/errors/play?return=%2Freview');
    expect(screen.getByRole('link', { name: 'Empezar tarjetas' })).toHaveAttribute('href', '#/flashcards');
    expect(screen.getByText('10 nuevas')).toBeInTheDocument();
    expect(screen.getByText('Retirados')).toBeInTheDocument();
  });

  it('shows the empty state for errors when none were ever made', async () => {
    const api = { getReviewSummary: vi.fn(async () => ({ errors: { due: 0, active: 0, retired: 0 }, vocab: { due: 0, newAvailable: 0, learning: 3, total: 40 } })) };
    renderWithApp(<ReviewPage />, { api });
    expect(await screen.findByText('No tienes errores pendientes')).toBeInTheDocument();
    expect(screen.getByText('Hoy no te toca ninguna tarjeta. Vuelve mañana.')).toBeInTheDocument();
  });

  it('says nothing is due when errors exist but none vence hoy', async () => {
    const api = { getReviewSummary: vi.fn(async () => ({ errors: { due: 0, active: 4, retired: 1 }, vocab: { due: 0, newAvailable: 0, learning: 3, total: 40 } })) };
    renderWithApp(<ReviewPage />, { api });
    expect(await screen.findByText(/Nada vence hoy/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Empezar errores' })).not.toBeInTheDocument();
  });

  it('shows an error banner', async () => {
    renderWithApp(<ReviewPage />, { api: { getReviewSummary: vi.fn(async () => { throw new Error('x'); }) } });
    expect(await screen.findByText('No he podido cargar el repaso')).toBeInTheDocument();
  });
});
