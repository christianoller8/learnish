import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api/errors.js';
import { ExplainButton } from './ExplainButton.jsx';
import { renderWithApp } from './testUtils.jsx';

const explanation = { attemptId: 7, questionId: 'q.1', model: 'claude-haiku-5-5', cached: false, whyWrongEs: 'Porque *has been* no encaja.', whyRightEs: 'Se usa *since* con un punto en el tiempo.', tipEs: 'Since = desde un momento.', createdAt: 1 };
const ready = { configured: true, consent: true, dailyLimit: 30, usedToday: 0, features: [] };

function makeApi(overrides = {}) {
  return {
    getAiSettings: vi.fn(async () => ready),
    explainAttempt: vi.fn(async () => ({ explanation })),
    ...overrides,
  };
}

beforeEach(() => window.localStorage.clear());

/** Mounts and unmounts the button, like moving between questions does. */
function Harness() {
  const [show, setShow] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setShow((value) => !value)}>
        alternar
      </button>
      {show && <ExplainButton attemptId={7} />}
    </>
  );
}

describe('ExplainButton', () => {
  it('forgets the failure of one attempt when it is rendered for another one', async () => {
    const api = makeApi({
      explainAttempt: vi.fn(async () => {
        throw new ApiError(502, 'AI_UNAVAILABLE', 'caído');
      }),
    });
    function Questions() {
      const [attempt, setAttempt] = useState(7);
      return (
        <>
          <button type="button" onClick={() => setAttempt(8)}>
            siguiente pregunta
          </button>
          <ExplainButton attemptId={attempt} />
        </>
      );
    }
    renderWithApp(<Questions />, { api });
    await userEvent.click(await screen.findByRole('button', { name: 'Explícame este error' }));
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'siguiente pregunta' }));
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Explícame este error' })).toBeInTheDocument();
  });

  it('shows the three parts and the AI footer, and does not ask again for the same attempt', async () => {
    const api = makeApi();
    renderWithApp(<Harness />, { api });
    expect(screen.getByText('Se envían a Anthropic la pregunta y tu respuesta.')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Explícame este error' }));
    expect(await screen.findByText('Por qué tu respuesta no encaja')).toBeInTheDocument();
    expect(screen.getByText('Por qué la correcta sí')).toBeInTheDocument();
    expect(screen.getByText('Truco para recordarlo')).toBeInTheDocument();
    expect(screen.getByText(/Explicación generada por IA/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Explícame este error' })).not.toBeInTheDocument();
    expect(api.explainAttempt).toHaveBeenCalledTimes(1);
    expect(api.explainAttempt).toHaveBeenCalledWith(7);
    await userEvent.click(screen.getByRole('button', { name: 'alternar' }));
    await userEvent.click(screen.getByRole('button', { name: 'alternar' }));
    expect(await screen.findByText('Truco para recordarlo')).toBeInTheDocument();
    expect(api.explainAttempt).toHaveBeenCalledTimes(1);
  });

  it('thinks out loud while Claude works', async () => {
    let resolve;
    const api = makeApi({ explainAttempt: vi.fn(() => new Promise((r) => (resolve = r))) });
    renderWithApp(<ExplainButton attemptId={7} />, { api });
    await userEvent.click(await screen.findByRole('button', { name: 'Explícame este error' }));
    expect(await screen.findByText('Claude está pensando…')).toBeInTheDocument();
    resolve({ explanation });
    expect(await screen.findByText('Truco para recordarlo')).toBeInTheDocument();
  });

  it('explains that the key is missing and links to Settings without calling the server', async () => {
    const api = makeApi({ getAiSettings: vi.fn(async () => ({ ...ready, configured: false })) });
    renderWithApp(<ExplainButton attemptId={7} />, { api });
    await vi.waitFor(() => expect(api.getAiSettings).toHaveBeenCalled());
    await userEvent.click(await screen.findByRole('button', { name: 'Explícame este error' }));
    expect(await screen.findByText('Para pedir explicaciones con IA, añade tu clave en Ajustes.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a Ajustes' })).toHaveAttribute('href', '#/settings');
    expect(api.explainAttempt).not.toHaveBeenCalled();
  });

  it('explains that the consent is missing', async () => {
    const api = makeApi({ getAiSettings: vi.fn(async () => ({ ...ready, consent: false })) });
    renderWithApp(<ExplainButton attemptId={7} />, { api });
    await vi.waitFor(() => expect(api.getAiSettings).toHaveBeenCalled());
    await userEvent.click(await screen.findByRole('button', { name: 'Explícame este error' }));
    expect(await screen.findByText(/Se envían a Anthropic la pregunta y tu respuesta\. Dalo por bueno/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a Ajustes' })).toBeInTheDocument();
  });

  it('shows the daily limit from the server', async () => {
    const api = makeApi({
      explainAttempt: vi.fn(async () => {
        throw new ApiError(429, 'AI_DAILY_LIMIT', 'límite');
      }),
    });
    renderWithApp(<ExplainButton attemptId={7} />, { api });
    await userEvent.click(await screen.findByRole('button', { name: 'Explícame este error' }));
    expect(await screen.findByText('Has llegado al límite de 30 explicaciones al día.')).toBeInTheDocument();
  });

  it('offers a retry when the failure is transient', async () => {
    const explainAttempt = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(503, 'AI_UNAVAILABLE', 'Claude está saturado'))
      .mockResolvedValueOnce({ explanation });
    renderWithApp(<ExplainButton attemptId={7} />, { api: makeApi({ explainAttempt }) });
    await userEvent.click(await screen.findByRole('button', { name: 'Explícame este error' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Truco para recordarlo')).toBeInTheDocument();
    expect(explainAttempt).toHaveBeenCalledTimes(2);
  });
});
