import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api/errors.js';
import { renderWithApp } from '../practice/testUtils.jsx';
import WritingEditorPage from './WritingEditorPage.jsx';

const task = {
  task: {
    id: 'writing-p1-001',
    type: 'writing.p1',
    genre: 'essay',
    title: 'Should cities have fewer cars?',
    context: 'In your English class you have been talking about transport.',
    question: 'Should cities have fewer cars?',
    notes: ['cost', 'the environment'],
    targetReader: 'teacher',
    register: 'neutral',
    wordRange: [140, 190],
    usefulLanguage: ['On the one hand'],
    checklistEs: ['Trata las dos notas'],
  },
  progress: { status: 'new', bestScore: null, maxScore: 20, sessions: 0 },
};

function makeApi(overrides = {}) {
  return {
    getTask: vi.fn(async () => task),
    listWritingSubmissions: vi.fn(async () => ({ items: [] })),
    getWritingSubmission: vi.fn(async () => ({ submission: { id: 3, text: 'Saved text', version: 5 } })),
    createWritingSubmission: vi.fn(async () => ({ submission: { id: 3, text: '', version: 1 } })),
    saveWritingDraft: vi.fn(async (_id, { version }) => ({ submission: { id: 3, version: version + 1 } })),
    submitWriting: vi.fn(async () => ({ submission: { id: 3 }, rewards: { xpGained: 20 } })),
    ...overrides,
  };
}

const typeText = (value) => fireEvent.change(screen.getByLabelText('Tu texto'), { target: { value } });

describe('WritingEditorPage', () => {
  it('shows the statement with the two notes and the live word count against 140-190', async () => {
    renderWithApp(<WritingEditorPage />, { api: makeApi(), path: '/writing/task/writing-p1-001' });
    expect(await screen.findByText('Write about:')).toBeInTheDocument();
    expect(screen.getByText('(your own idea)')).toBeInTheDocument();
    typeText('one two three');
    expect(screen.getByText('3 palabras, faltan 137')).toBeInTheDocument();
    typeText(Array.from({ length: 150 }, (_, i) => `w${i}`).join(' '));
    expect(screen.getByText('150 palabras, dentro del rango')).toBeInTheDocument();
    typeText(Array.from({ length: 200 }, (_, i) => `w${i}`).join(' '));
    expect(screen.getByText('200 palabras, sobran 10')).toBeInTheDocument();
  });

  it('turns off the spell checker like the exam', async () => {
    renderWithApp(<WritingEditorPage />, { api: makeApi(), path: '/writing/task/writing-p1-001' });
    const area = await screen.findByLabelText('Tu texto');
    expect(area).toHaveAttribute('spellcheck', 'false');
    expect(area).toHaveAttribute('autocomplete', 'off');
    expect(area).toHaveAttribute('lang', 'en');
  });

  it('creates the draft with the first save and sends its version', async () => {
    const api = makeApi();
    renderWithApp(<WritingEditorPage />, { api, path: '/writing/task/writing-p1-001' });
    await screen.findByLabelText('Tu texto');
    expect(api.createWritingSubmission).not.toHaveBeenCalled();
    typeText('Hello there');
    fireEvent.blur(screen.getByLabelText('Tu texto'));
    await waitFor(() => expect(api.saveWritingDraft).toHaveBeenCalledWith(3, { text: 'Hello there', version: 1 }));
    expect(api.createWritingSubmission).toHaveBeenCalledWith({ taskId: 'writing-p1-001' });
    expect(await screen.findByText(/Guardado/)).toBeInTheDocument();
  });

  it('asks before submitting outside the range, then submits with the saved version and opens the submission', async () => {
    const api = makeApi();
    renderWithApp(<WritingEditorPage />, { api, path: '/writing/task/writing-p1-001' });
    await screen.findByLabelText('Tu texto');
    typeText('Short text only');
    await userEvent.click(screen.getByRole('button', { name: 'Entregar' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/El examen pide entre 140 y 190 palabras/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Entregar' }));
    await waitFor(() => expect(api.submitWriting).toHaveBeenCalledWith(3, { version: 2 }));
    await waitFor(() => expect(window.location.hash).toBe('#/writing/submission/3'));
  });

  it('cannot submit an empty text', async () => {
    renderWithApp(<WritingEditorPage />, { api: makeApi(), path: '/writing/task/writing-p1-001' });
    await screen.findByLabelText('Tu texto');
    expect(screen.getByRole('button', { name: 'Entregar' })).toBeDisabled();
  });

  it('offers to keep my text or the saved one when another tab changed the draft', async () => {
    const api = makeApi({
      listWritingSubmissions: vi.fn(async () => ({ items: [{ id: 3, status: 'draft', examSessionId: null }] })),
      getWritingSubmission: vi.fn(async () => ({ submission: { id: 3, text: 'Saved text', version: 5 } })),
      saveWritingDraft: vi.fn().mockRejectedValueOnce(new ApiError(409, 'STALE_DRAFT', 'otra pestaña')).mockResolvedValue({ submission: { id: 3, version: 6 } }),
    });
    renderWithApp(<WritingEditorPage />, { api, path: '/writing/task/writing-p1-001' });
    const area = await screen.findByLabelText('Tu texto');
    expect(area).toHaveValue('Saved text');
    typeText('My newer text');
    fireEvent.blur(area);
    expect(await screen.findByText('Este borrador se ha cambiado en otra pestaña')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mantener mi texto' }));
    await waitFor(() => expect(screen.queryByText('Este borrador se ha cambiado en otra pestaña')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Tu texto')).toHaveValue('My newer text');
  });

  it('recovers the local copy kept while the server was down', async () => {
    localStorage.setItem('learnish.writing.backup.writing-p1-001', 'Text written offline');
    renderWithApp(<WritingEditorPage />, { api: makeApi(), path: '/writing/task/writing-p1-001' });
    expect(await screen.findByLabelText('Tu texto')).toHaveValue('Text written offline');
  });

  it('reports an offline server with a local copy', async () => {
    const api = makeApi({ createWritingSubmission: vi.fn().mockRejectedValue(new ApiError(0, 'NETWORK', 'sin red')) });
    renderWithApp(<WritingEditorPage />, { api, path: '/writing/task/writing-p1-001' });
    await screen.findByLabelText('Tu texto');
    typeText('Offline essay');
    fireEvent.blur(screen.getByLabelText('Tu texto'));
    expect(await screen.findAllByText('Sin servidor: copia local')).not.toHaveLength(0);
    expect(localStorage.getItem('learnish.writing.backup.writing-p1-001')).toBe('Offline essay');
  });
});
