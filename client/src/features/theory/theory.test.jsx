import { configure, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'wouter';
import { describe, expect, it, vi } from 'vitest';
import { renderWithApp, sample } from '../dashboard/renderWithApp.jsx';
import IndexPage from './IndexPage.jsx';
import TopicPage from './TopicPage.jsx';

configure({ asyncUtilTimeout: 5000 });

const speechDouble = vi.hoisted(() => ({ value: null }));
vi.mock('../../lib/speech/index.js', async (importOriginal) => ({ ...(await importOriginal()), useSpeech: () => speechDouble.value }));
speechDouble.value = { supported: true, ready: true, available: true, speaking: false, speak: async () => 'ended', stop: () => {} };

const list = {
  items: [
    { id: 'guide-writing', kind: 'guide', title: 'Writing paper guide', titleEs: 'Guía del paper de Writing', summaryEs: 'Qué se pide.', tags: ['writing'], readAt: null, miniTest: null },
    { id: 'grammar-conditionals', kind: 'grammar', title: 'Conditionals', titleEs: 'Condicionales', summaryEs: 'Cuatro tipos.', tags: ['conditionals'], readAt: 123, miniTest: { taskId: 'mt-conditionals', questionCount: 8, bestRatio: 0.875, passed: true } },
    { id: 'grammar-passive', kind: 'grammar', title: 'Passive', titleEs: 'Pasiva', summaryEs: 'Voz pasiva.', tags: ['passive'], readAt: null, miniTest: { taskId: 'mt-passive', questionCount: 8, bestRatio: 0.5, passed: false } },
  ],
};

const topic = {
  id: 'grammar-conditionals',
  kind: 'grammar',
  title: 'Conditionals',
  titleEs: 'Condicionales',
  summaryEs: 'Los cuatro tipos.',
  examRelevance: ['rue.p4', 'drill'],
  sections: [
    {
      heading: 'Zero and first',
      headingEs: 'Cero y primero',
      paragraphsEs: ['Usan presente tras **if**.'],
      bullets: ['Zero: if + present'],
      table: { columns: ['Tipo', 'Uso'], rows: [['Second', 'past simple']] },
      examples: [{ en: 'If it *rains*, we stay.', es: 'Si llueve, nos quedamos.', note: 'No will tras if.' }],
    },
  ],
  commonMistakes: [{ wrong: 'If it will rain', right: 'If it rains', whyEs: 'Sin will.' }],
  examTipsEs: ['Mira el tiempo de cada cláusula.'],
};

const topicResponse = (readAt = null) => ({ topic, readAt, miniTest: { taskId: 'mt-conditionals', questionCount: 8, bestRatio: null, passed: false } });

describe('Theory index', () => {
  it('groups guides and grammar and shows read state and mini-test result', async () => {
    renderWithApp(<IndexPage />, { api: { listTheory: vi.fn(async () => list) } });
    expect(await screen.findByRole('heading', { name: 'Guías del examen' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Gramática B2' })).toBeInTheDocument();
    expect(screen.getByText('Mini-test aprobado')).toBeInTheDocument();
    expect(screen.getByText(/Mini-test 50\s%/)).toBeInTheDocument();
    expect(screen.getAllByText('Sin leer')).toHaveLength(2);
    expect(screen.getByText('Has leído 1 de 3 fichas. Cada tema de gramática tiene un mini-test.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Condicionales/ })).toHaveAttribute('href', '#/theory/grammar-conditionals');
  });

  it('filters by text and shows an empty state', async () => {
    renderWithApp(<IndexPage />, { api: { listTheory: vi.fn(async () => list) } });
    const input = await screen.findByLabelText('Filtrar fichas');
    await userEvent.type(input, 'pasiva');
    expect(screen.queryByText('Condicionales')).not.toBeInTheDocument();
    expect(screen.getByText('Pasiva')).toBeInTheDocument();
    await userEvent.clear(input);
    await userEvent.type(input, 'zzzz');
    expect(await screen.findByText('Sin resultados para «zzzz»')).toBeInTheDocument();
  });
});

describe('Theory topic', () => {
  const render = (api) =>
    renderWithApp(
      <Route path="/theory/:topicId">
        <TopicPage />
      </Route>,
      { api, route: '/theory/grammar-conditionals' },
    );

  it('renders the sheet with rich text, table, examples in English, mistakes and the mini-test link', async () => {
    render({ getTheory: vi.fn(async () => topicResponse()), getAlbum: vi.fn(async () => sample.album) });
    expect(await screen.findByRole('heading', { level: 1, name: 'Condicionales' })).toBeInTheDocument();
    expect(screen.getByText('if', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Tipo' })).toBeInTheDocument();
    const example = screen.getByText('rains', { selector: 'em' }).closest('p');
    expect(example).toHaveAttribute('lang', 'en');
    expect(screen.getByText('If it will rain')).toBeInTheDocument();
    expect(screen.getByText('Part 4')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Hacer el mini-test (8)' })).toHaveAttribute(
      'href',
      '#/practice/task/mt-conditionals?mode=minitest&return=%2Ftheory%2Fgrammar-conditionals',
    );
  });

  it('speaks each English example without its emphasis marks', async () => {
    const speak = vi.fn(async () => 'ended');
    speechDouble.value = { supported: true, ready: true, available: true, speaking: false, speak, stop: vi.fn() };
    render({ getTheory: vi.fn(async () => topicResponse()), getAlbum: vi.fn(async () => sample.album) });
    await userEvent.click(await screen.findByRole('button', { name: 'Escuchar el ejemplo' }));
    expect(speak).toHaveBeenCalledWith('If it rains, we stay.');
  });

  it('disables the example speaker when there is no English voice', async () => {
    speechDouble.value = { supported: true, ready: true, available: false, speaking: false, speak: vi.fn(), stop: vi.fn() };
    render({ getTheory: vi.fn(async () => topicResponse()), getAlbum: vi.fn(async () => sample.album) });
    expect(await screen.findByRole('button', { name: 'Escuchar el ejemplo' })).toBeDisabled();
  });

  it('marks the sheet as read from the button and shows it as read', async () => {
    const getTheory = vi.fn().mockResolvedValueOnce(topicResponse()).mockResolvedValue(topicResponse(1700000000000));
    const markTheoryRead = vi.fn(async () => ({ readAt: 1700000000000, rewards: { xpGained: 5 } }));
    render({ getTheory, markTheoryRead, getAlbum: vi.fn(async () => sample.album) });
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar como leída' }));
    await waitFor(() => expect(markTheoryRead).toHaveBeenCalledWith('grammar-conditionals'));
    expect(await screen.findByText('Leída')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Marcar como leída' })).not.toBeInTheDocument();
  });

  it('does not offer to mark a sheet that is already read', async () => {
    render({ getTheory: vi.fn(async () => topicResponse(1)), getAlbum: vi.fn(async () => sample.album) });
    expect(await screen.findByText('Leída')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Marcar como leída' })).not.toBeInTheDocument();
  });

  it('shows an error with retry when the sheet cannot load', async () => {
    render({ getTheory: vi.fn(async () => { throw new Error('x'); }), getAlbum: vi.fn(async () => sample.album) });
    expect(await screen.findByText('No he podido abrir la ficha')).toBeInTheDocument();
  });
});
