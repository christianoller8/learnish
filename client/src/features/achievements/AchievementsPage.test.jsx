import { configure, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithApp, sample } from '../dashboard/renderWithApp.jsx';
import AchievementsPage from './AchievementsPage.jsx';

configure({ asyncUtilTimeout: 5000 });

const makeApi = (over = {}) => ({
  getGamification: vi.fn(async () => sample.gamification),
  getAlbum: vi.fn(async () => sample.album),
  markAlbumSeen: vi.fn(async () => ({ albumSeenAt: 1800000000000 })),
  listXpEvents: vi.fn(async () => ({ items: [{ id: 1, occurredAt: 1800000000000, source: 'question_first', labelEs: '7 aciertos en primer intento', amount: 70 }] })),
  ...over,
});

describe('AchievementsPage header', () => {
  it('shows the level, the XP and what is left for the next one', async () => {
    renderWithApp(<AchievementsPage />, { api: makeApi(), route: '/achievements' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Nivel 3, Aprendiz de gramática' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Progreso hacia el siguiente nivel' })).toHaveAttribute('aria-valuenow', '5');
    expect(screen.getByText(/Te faltan 380 para «Nivel 4»/)).toBeInTheDocument();
  });

  it('shows an error banner when the level cannot load', async () => {
    renderWithApp(<AchievementsPage />, { api: makeApi({ getGamification: vi.fn(async () => { throw new Error('x'); }) }), route: '/achievements' });
    expect(await screen.findByText('No he podido cargar tu nivel')).toBeInTheDocument();
  });
});

describe('Album tab', () => {
  it('opens the first page with gaps, with stuck stickers, numbered slots and the New pill', async () => {
    renderWithApp(<AchievementsPage />, { api: makeApi(), route: '/achievements' });
    // rue.p1 has one sticker and one gap, so it is the first page with a gap.
    expect(await screen.findByRole('heading', { level: 2, name: /Reading y Use of English, Parte 1/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Cromo 1, Part 1.*7 de 8/ })).toBeInTheDocument();
    expect(screen.getByText('Nuevo')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cromo 2, por conseguir: Second reading' })).toHaveAttribute('href', '#/practice/task/rue-p1-002');
    expect(screen.getByText('de 3 cromos')).toBeInTheDocument();
  });

  it('marks the album as seen when it opens, yet keeps the New pill for this visit', async () => {
    const api = makeApi();
    const { queryClient } = renderWithApp(<AchievementsPage />, { api, route: '/achievements' });
    await waitFor(() => expect(api.markAlbumSeen).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(queryClient.getQueryData(['album']).albumSeenAt).toBe(1800000000000));
    expect(queryClient.getQueryData(['album']).pages[0].stickers[0].isNew).toBe(false);
    expect(screen.getByText('Nuevo')).toBeInTheDocument();
  });

  it('switches page from the index and shows the empty-page invitation', async () => {
    renderWithApp(<AchievementsPage />, { api: makeApi(), route: '/achievements' });
    const index = await screen.findByRole('navigation', { name: 'Páginas del álbum' });
    await userEvent.click(within(index).getByRole('button', { name: /Parte 2/ }));
    expect(await screen.findByText('Ningún cromo en esta página')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Empezar A day out with the cousins/ })).toHaveAttribute('href', '#/practice/task/rue-p2-001');
    expect(within(index).getByRole('button', { name: /Parte 2/ })).toHaveAttribute('aria-current', 'page');
  });

  it('shows an error banner for the album', async () => {
    renderWithApp(<AchievementsPage />, { api: makeApi({ getAlbum: vi.fn(async () => { throw new Error('x'); }) }), route: '/achievements' });
    expect(await screen.findByText('No he podido cargar el álbum')).toBeInTheDocument();
  });
});

describe('Badges tab', () => {
  it('lists unlocked badges as stickers and the rest as slots with progress, and filters', async () => {
    renderWithApp(<AchievementsPage />, { api: makeApi(), route: '/achievements?tab=badges' });
    expect(await screen.findByText('de 2 insignias')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Insignia 1, Primer paso, Bronce, conseguida' })).toBeInTheDocument();
    const slot = screen.getByRole('button', { name: /Insignia 2, Semana redonda, por conseguir/ });
    expect(within(slot).getByText('3 de 7')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Por conseguir' }));
    expect(screen.queryByRole('button', { name: /Insignia 1,/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Conseguidas' }));
    expect(screen.queryByRole('button', { name: /Insignia 2,/ })).not.toBeInTheDocument();
  });

  it('opens a detail dialog with the criterion and the progress', async () => {
    renderWithApp(<AchievementsPage />, { api: makeApi(), route: '/achievements?tab=badges' });
    await userEvent.click(await screen.findByRole('button', { name: /Insignia 2, Semana redonda/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Semana redonda' });
    expect(within(dialog).getByText('Estudia 7 días seguidos.')).toBeInTheDocument();
    expect(within(dialog).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '43');
  });
});

describe('Levels tab', () => {
  it('highlights the current level and lists the latest XP movements', async () => {
    renderWithApp(<AchievementsPage />, { api: makeApi(), route: '/achievements?tab=levels' });
    const ladder = await screen.findByRole('list', { name: 'Niveles' });
    expect(within(ladder).getAllByRole('listitem')).toHaveLength(20);
    const current = within(ladder).getByText('Estás aquí').closest('li');
    expect(current).toHaveAttribute('aria-current', 'step');
    expect(await screen.findByText('7 aciertos en primer intento')).toBeInTheDocument();
    expect(screen.getByText('+70 XP')).toBeInTheDocument();
  });
});
