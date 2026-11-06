import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api/errors.js';
import { renderWithApp } from '../practice/testUtils.jsx';
import SubmissionPage from './SubmissionPage.jsx';

const submission = (extra = {}) => ({
  id: 3,
  taskId: 'writing-p1-001',
  status: 'submitted',
  text: 'Cities should have fewer cars because of pollution.',
  wordCount: 8,
  version: 3,
  isFirstSubmission: true,
  updatedAt: 1,
  selfScores: null,
  selfTotal: null,
  ai: { status: 'none', feedback: null, model: null, errorCode: null },
  ...extra,
});

const feedback = {
  scores: {
    content: { score: 4, justificationEs: 'Tratas las dos notas.' },
    communicativeAchievement: { score: 3, justificationEs: 'Registro correcto.' },
    organisation: { score: 4, justificationEs: 'Buenos conectores.' },
    language: { score: 3, justificationEs: 'Algunos errores.' },
  },
  overallEs: 'Un ensayo claro.',
  strengthsEs: ['Buena estructura'],
  improvementsEs: ['Más variedad léxica'],
  corrections: [{ original: 'He go', corrected: 'He goes', explanationEs: 'Concordancia.', category: 'grammar' }],
  upgrades: [{ original: 'good', suggestion: 'beneficial', whyEs: 'Más preciso.' }],
  taskCompletionEs: 'Cumple.',
  estimatedLevel: 'B2',
};

function makeApi(overrides = {}) {
  // The server keeps what is saved: the double does too, so refetches see the new state.
  const server = { current: submission() };
  return {
    server,
    getWritingSubmission: vi.fn(async () => ({ submission: server.current })),
    getTask: vi.fn(async () => ({ task: { id: 'writing-p1-001', title: 'Should cities have fewer cars?' }, progress: {} })),
    getModelAnswer: vi.fn(async () => ({ text: 'Model essay text.', wordCount: 3, commentaryEs: 'Estructura clara.', scores: { content: 5, communicativeAchievement: 4, organisation: 5, language: 4 } })),
    saveWritingSelfAssessment: vi.fn(async (_id, scores) => {
      server.current = submission({ selfScores: scores, selfTotal: 15 });
      return { submission: server.current, rewards: { xpGained: 5 } };
    }),
    getAiSettings: vi.fn(async () => ({ configured: true, consent: true, usedToday: 2, dailyLimit: 20, costEstimateUsd: '0,07–0,17' })),
    requestAiFeedback: vi.fn(async () => {
      server.current = submission({ ai: { status: 'done', feedback, model: 'claude-opus-5-5', errorCode: null } });
      return { submission: server.current };
    }),
    updateProfile: vi.fn(async () => ({})),
    ...overrides,
  };
}

const score = async (user, criterion, value) => {
  const group = screen.getByRole('radiogroup', { name: `Puntuación de ${criterion}` });
  await user.click(within(group).getByRole('radio', { name: String(value) }));
};

describe('SubmissionPage: self assessment and model', () => {
  it('needs the four criteria, saves them, and then unlocks the model comparison', async () => {
    const api = makeApi();
    renderWithApp(<SubmissionPage />, { api, path: '/writing/submission/3' });
    const user = userEvent.setup();
    expect(await screen.findByRole('heading', { name: 'Autoevaluación' })).toBeInTheDocument();
    // The model waits for the self assessment.
    expect(screen.getByText(/Compara con el modelo cuando hayas guardado/)).toBeInTheDocument();

    await score(user, 'Content', 4);
    await user.click(screen.getByRole('button', { name: 'Guardar autoevaluación' }));
    expect(await screen.findByText('Puntúa los cuatro criterios')).toBeInTheDocument();
    expect(api.saveWritingSelfAssessment).not.toHaveBeenCalled();

    await score(user, 'Communicative Achievement', 3);
    await score(user, 'Organisation', 5);
    await score(user, 'Language', 3);
    // The descriptor of the chosen band is shown.
    expect(screen.getAllByText(/Vocabulario y estructuras suficientes/).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Guardar autoevaluación' }));
    await waitFor(() => expect(api.saveWritingSelfAssessment).toHaveBeenCalledWith(3, { content: 4, communicativeAchievement: 3, organisation: 5, language: 3 }));
    expect(await screen.findByText('Model essay text.')).toBeInTheDocument();
    expect(screen.getByText('Estructura clara.')).toBeInTheDocument();
  });

  it('lets you see the model without self-assessing', async () => {
    renderWithApp(<SubmissionPage />, { api: makeApi(), path: '/writing/submission/3' });
    await userEvent.click(await screen.findByRole('button', { name: 'Ver el modelo sin autoevaluar' }));
    expect(await screen.findByText('Model essay text.')).toBeInTheDocument();
  });

  it('marks repeated submissions as review', async () => {
    const api = makeApi({ getWritingSubmission: vi.fn(async () => ({ submission: submission({ isFirstSubmission: false }) })) });
    renderWithApp(<SubmissionPage />, { api, path: '/writing/submission/3' });
    expect(await screen.findByText('Esta entrega es de repaso')).toBeInTheDocument();
  });

  it('sends a draft to the editor', async () => {
    const api = makeApi({ getWritingSubmission: vi.fn(async () => ({ submission: submission({ status: 'draft' }) })) });
    renderWithApp(<SubmissionPage />, { api, path: '/writing/submission/3' });
    await waitFor(() => expect(window.location.hash).toBe('#/writing/task/writing-p1-001'));
  });
});

describe('SubmissionPage: feedback with AI', () => {
  it('without a key it points to Settings', async () => {
    const api = makeApi({ getAiSettings: vi.fn(async () => ({ configured: false, consent: false, usedToday: 0, dailyLimit: 20, costEstimateUsd: '0,07–0,17' })) });
    renderWithApp(<SubmissionPage />, { api, path: '/writing/submission/3' });
    expect(await screen.findByText('Falta tu clave de Anthropic')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a Ajustes' })).toHaveAttribute('href', '#/settings');
  });

  it('without consent it explains what is sent and records the consent', async () => {
    const api = makeApi({ getAiSettings: vi.fn(async () => ({ configured: true, consent: false, usedToday: 0, dailyLimit: 20, costEstimateUsd: '0,07–0,17' })) });
    renderWithApp(<SubmissionPage />, { api, path: '/writing/submission/3' });
    expect(await screen.findByText(/Tu redacción se enviará a Anthropic/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: /Doy mi consentimiento/ }));
    await waitFor(() => expect(api.updateProfile).toHaveBeenCalledWith({ aiConsent: true }));
  });

  it('asks for the feedback and shows the scores, corrections and upgrades', async () => {
    const api = makeApi();
    renderWithApp(<SubmissionPage />, { api, path: '/writing/submission/3' });
    expect(await screen.findByText(/Cuesta unos 0,07–0,17 US\$/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Pedir feedback con IA' }));
    await waitFor(() => expect(api.requestAiFeedback).toHaveBeenCalledWith(3));
    expect(await screen.findByText('Un ensayo claro.')).toBeInTheDocument();
    expect(screen.getByText('He go')).toBeInTheDocument();
    expect(screen.getByText('beneficial')).toBeInTheDocument();
    expect(screen.getByText('Nivel estimado:', { exact: false })).toBeInTheDocument();
  });

  it('shows the loading state while the correction runs', async () => {
    let finish;
    const api = makeApi({ requestAiFeedback: vi.fn(() => new Promise((resolve) => (finish = resolve))) });
    renderWithApp(<SubmissionPage />, { api, path: '/writing/submission/3' });
    await userEvent.click(await screen.findByRole('button', { name: 'Pedir feedback con IA' }));
    expect(await screen.findByText(/Leyendo tu redacción/)).toBeInTheDocument();
    api.server.current = submission({ ai: { status: 'done', feedback, model: 'm', errorCode: null } });
    finish({ submission: api.server.current });
    expect(await screen.findByText('Un ensayo claro.')).toBeInTheDocument();
  });

  it.each([
    ['AI_BILLING', 'Tu cuenta de Anthropic no tiene saldo disponible.', false],
    ['AI_OFFLINE', 'No hay conexión con Anthropic. Revisa tu Internet.', true],
    ['AI_BAD_RESPONSE', 'La respuesta llegó incompleta; vuelve a intentarlo.', true],
  ])('explains %s', async (code, message, retry) => {
    const api = makeApi({ requestAiFeedback: vi.fn().mockRejectedValue(new ApiError(502, code, 'x')) });
    renderWithApp(<SubmissionPage />, { api, path: '/writing/submission/3' });
    await userEvent.click(await screen.findByRole('button', { name: 'Pedir feedback con IA' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByText('No disponible ahora')).toBeInTheDocument();
    if (retry) expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    else expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
  });

  it('sends invalid keys to Settings', async () => {
    const api = makeApi({ requestAiFeedback: vi.fn().mockRejectedValue(new ApiError(422, 'AI_KEY_INVALID', 'x')) });
    renderWithApp(<SubmissionPage />, { api, path: '/writing/submission/3' });
    await userEvent.click(await screen.findByRole('button', { name: 'Pedir feedback con IA' }));
    expect(await screen.findByText('La clave de API no es válida o no tiene permisos.')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Ir a Ajustes' }).length).toBeGreaterThan(0);
  });

  it('blocks the button at the daily limit', async () => {
    const api = makeApi({ getAiSettings: vi.fn(async () => ({ configured: true, consent: true, usedToday: 20, dailyLimit: 20, costEstimateUsd: '0,07–0,17' })) });
    renderWithApp(<SubmissionPage />, { api, path: '/writing/submission/3' });
    expect(await screen.findByRole('button', { name: 'Pedir feedback con IA' })).toBeDisabled();
  });

  it('shows a stored feedback without asking again', async () => {
    const api = makeApi({ getWritingSubmission: vi.fn(async () => ({ submission: submission({ ai: { status: 'done', feedback, model: 'claude-opus-5-5', errorCode: null } }) })) });
    renderWithApp(<SubmissionPage />, { api, path: '/writing/submission/3' });
    expect(await screen.findByText('Un ensayo claro.')).toBeInTheDocument();
    expect(api.requestAiFeedback).not.toHaveBeenCalled();
  });
});
