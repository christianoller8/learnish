import { configure, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'wouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithApp } from '../dashboard/renderWithApp.jsx';
import DecksPage from './DecksPage.jsx';
import SessionPage from './SessionPage.jsx';

configure({ asyncUtilTimeout: 5000 });

const speechDouble = vi.hoisted(() => ({ value: null }));
vi.mock('../../lib/speech/index.js', async (importOriginal) => ({ ...(await importOriginal()), useSpeech: () => speechDouble.value }));
const makeSpeech = (over = {}) => ({ supported: true, ready: true, available: true, speaking: false, speak: vi.fn(async () => 'ended'), stop: vi.fn(), ...over });
beforeEach(() => {
  speechDouble.value = makeSpeech();
});

const card = (id, front, back) => ({ id, deck: 'phrasal-verbs', front, back, meaningEs: `${back} (es)`, example: `Example with ${front}.`, tags: [], difficulty: 2 });
const queue = {
  items: [
    { card: card('pv-001', 'put off', 'postpone'), srs: null, isNew: true },
    { card: card('pv-002', 'carry out', 'do'), srs: { box: 2, dueDay: '2026-11-05' }, isNew: false },
  ],
};
const rewards = (xp) => ({ xpGained: xp, xpTotal: 10, items: [], level: {}, badgesUnlocked: [], sticker: null, streak: {}, dailyGoal: {} });

function renderSession(api, route = '/flashcards/phrasal-verbs') {
  return renderWithApp(
    <Route path="/flashcards/:deck">
      <SessionPage />
    </Route>,
    { api, route },
  );
}

describe('SessionPage', () => {
  it('flips with Space, grades with a digit key and shows the summary at the end', async () => {
    const api = {
      getVocabQueue: vi.fn(async () => queue),
      gradeVocabCard: vi.fn(async () => ({ srs: { box: 2, dueDay: 'x' }, requeue: false, rewards: rewards(2) })),
    };
    renderSession(api);
    expect(await screen.findByText('put off')).toBeInTheDocument();
    expect(screen.getByText('1 de 2')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: '¿Qué tal ha ido?' })).not.toBeInTheDocument();

    await userEvent.keyboard(' ');
    expect(await screen.findByRole('group', { name: '¿Qué tal ha ido?' })).toBeInTheDocument();
    // A new card previews today, tomorrow, 3 days and 7 days.
    expect(screen.getByRole('button', { name: /Bien.*en 3 días/ })).toBeInTheDocument();

    await userEvent.keyboard('3');
    await waitFor(() => expect(api.gradeVocabCard).toHaveBeenCalledWith('pv-001', 'good'));
    expect(await screen.findByText('carry out')).toBeInTheDocument();
    expect(screen.getByText('2 de 2')).toBeInTheDocument();

    await userEvent.keyboard(' ');
    await userEvent.click(await screen.findByRole('button', { name: /Fácil/ }));
    expect(await screen.findByRole('heading', { name: 'Sesión terminada' })).toBeInTheDocument();
    expect(screen.getByText('+4 XP')).toBeInTheDocument();
  });

  it('does not grade before the card is flipped', async () => {
    const api = { getVocabQueue: vi.fn(async () => queue), gradeVocabCard: vi.fn() };
    renderSession(api);
    await screen.findByText('put off');
    await userEvent.keyboard('3');
    expect(api.gradeVocabCard).not.toHaveBeenCalled();
  });

  it('repeats an "again" card once at the end of the session', async () => {
    const api = {
      getVocabQueue: vi.fn(async () => ({ items: [queue.items[0]] })),
      gradeVocabCard: vi.fn(async () => ({ srs: { box: 1, dueDay: 'x' }, requeue: true, rewards: rewards(2) })),
    };
    renderSession(api);
    await screen.findByText('put off');
    await userEvent.keyboard(' ');
    await userEvent.keyboard('1');
    await waitFor(() => expect(screen.getByText('2 de 2')).toBeInTheDocument());
    await userEvent.keyboard(' ');
    await userEvent.keyboard('1');
    expect(await screen.findByRole('heading', { name: 'Sesión terminada' })).toBeInTheDocument();
    expect(api.gradeVocabCard).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Para repasar mañana')).toBeInTheDocument();
  });

  it('shows an error and keeps the card when the grade is not saved', async () => {
    const api = { getVocabQueue: vi.fn(async () => queue), gradeVocabCard: vi.fn(async () => { throw new Error('sin red'); }) };
    renderSession(api);
    await screen.findByText('put off');
    await userEvent.keyboard(' ');
    await userEvent.keyboard('2');
    expect(await screen.findByText('No se ha guardado tu nota')).toBeInTheDocument();
    expect(screen.getByText('1 de 2')).toBeInTheDocument();
  });

  it('opens one given card with ?card=', async () => {
    const api = { listVocabCards: vi.fn(async () => ({ items: queue.items.map((i) => ({ card: i.card, srs: i.srs })) })) };
    renderSession(api, '/flashcards/phrasal-verbs?card=pv-002');
    expect(await screen.findByText('carry out')).toBeInTheDocument();
    expect(screen.getByText('1 de 1')).toBeInTheDocument();
  });

  it('says there is nothing to study when the queue is empty', async () => {
    renderSession({ getVocabQueue: vi.fn(async () => ({ items: [] })) });
    expect(await screen.findByText('Hoy no te toca ninguna tarjeta')).toBeInTheDocument();
  });
});

describe('SessionPage pronunciation', () => {
  const api = () => ({ getVocabQueue: vi.fn(async () => queue), gradeVocabCard: vi.fn() });

  it('speaks the word with the button and the example once the card is flipped', async () => {
    renderSession(api());
    await screen.findByText('put off');
    expect(screen.queryByRole('button', { name: 'Escuchar el ejemplo' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Escuchar la pronunciación' }));
    expect(speechDouble.value.speak).toHaveBeenLastCalledWith('put off');
    await userEvent.click(screen.getByRole('button', { name: /Ver la respuesta/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Escuchar el ejemplo' }));
    expect(speechDouble.value.speak).toHaveBeenLastCalledWith('Example with put off.');
  }, 20_000);

  it('P speaks the visible face: the word on the front, the example on the back', async () => {
    renderSession(api());
    await screen.findByText('put off');
    await userEvent.keyboard('p');
    expect(speechDouble.value.speak).toHaveBeenLastCalledWith('put off');
    await userEvent.keyboard(' ');
    await screen.findByRole('group', { name: '¿Qué tal ha ido?' });
    await userEvent.keyboard('P');
    expect(speechDouble.value.speak).toHaveBeenLastCalledWith('Example with put off.');
  });

  it('says a collocation with its gap filled', async () => {
    const colloc = { items: [{ card: { ...card('c-1', 'make a ___', 'decision'), deck: 'collocations' }, srs: null, isNew: true }] };
    renderSession({ getVocabQueue: vi.fn(async () => colloc), gradeVocabCard: vi.fn() }, '/flashcards/collocations');
    await screen.findByText('make a ___');
    await userEvent.click(screen.getByRole('button', { name: 'Escuchar la pronunciación' }));
    expect(speechDouble.value.speak).toHaveBeenLastCalledWith('make a decision');
  });

  it('stops the sound when the button is pressed while speaking', async () => {
    speechDouble.value = makeSpeech({ speak: vi.fn(() => new Promise(() => {})) });
    renderSession(api());
    await screen.findByText('put off');
    const button = screen.getByRole('button', { name: 'Escuchar la pronunciación' });
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(button);
    expect(speechDouble.value.stop).toHaveBeenCalled();
  });

  it('disables the button when there is no English voice', async () => {
    speechDouble.value = makeSpeech({ available: false });
    renderSession(api());
    await screen.findByText('put off');
    expect(screen.getByRole('button', { name: 'Escuchar la pronunciación' })).toBeDisabled();
  });
});

describe('DecksPage', () => {
  const decks = { items: [{ deck: 'phrasal-verbs', title: 'Phrasal verbs', titleEs: 'Verbos compuestos', descriptionEs: 'Frecuentes.', total: 40, newAvailable: 10, due: 4, learned: 6 }] };
  it('lists the decks with their counts and a study link', async () => {
    renderWithApp(<DecksPage />, { api: { listDecks: vi.fn(async () => decks) } });
    expect(await screen.findByRole('heading', { name: 'Verbos compuestos' })).toBeInTheDocument();
    expect(screen.getByText('Hoy tienes 4 tarjetas para repasar y 10 nuevas.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Estudiar 14 tarjetas' })).toHaveAttribute('href', '#/flashcards/phrasal-verbs');
  });
  it('shows the empty and error states', async () => {
    const { unmount } = renderWithApp(<DecksPage />, { api: { listDecks: vi.fn(async () => ({ items: [] })) } });
    expect(await screen.findByText('Aún no hay mazos')).toBeInTheDocument();
    unmount();
    renderWithApp(<DecksPage />, { api: { listDecks: vi.fn(async () => { throw new Error('x'); }) } });
    expect(await screen.findByText('No he podido cargar los mazos')).toBeInTheDocument();
  });
});
