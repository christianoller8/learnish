import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithApp } from '../practice/testUtils.jsx';
import SpeakingTaskPage from './SpeakingTaskPage.jsx';

const p2 = {
  task: {
    id: 'speaking-p2-001',
    type: 'speaking.p2',
    title: 'Time spent outdoors',
    instructions: 'Compare two photographs and answer a question about them.',
    examinerPrompt: 'Here are your photographs.',
    scenes: [
      { caption: 'A family having a picnic', description: 'A family sits on a blanket.', keywords: ['family', 'park', 'sun'] },
      { caption: 'Two friends cycling', description: 'Two friends ride bicycles.', keywords: ['friends', 'bicycle', 'countryside'] },
    ],
    question: 'Why might the people have chosen to spend time in these places?',
    followUp: 'Which of these activities would you prefer?',
    usefulLanguage: ['Both pictures show'],
  },
  progress: {},
};

function makeApi(overrides = {}) {
  return {
    getTask: vi.fn(async () => p2),
    listRecordings: vi.fn(async () => ({ items: [] })),
    recordingAudioUrl: (id) => `/api/speaking/recordings/${id}/audio`,
    uploadRecording: vi.fn(async () => ({ recording: { id: 1 }, rewards: { xpGained: 5 } })),
    createSpeakingAssessment: vi.fn(async () => ({ assessment: { rawTotal: 44, isFirst: true }, rewards: { xpGained: 20 } })),
    deleteRecording: vi.fn(async () => null),
    ...overrides,
  };
}

describe('SpeakingTaskPage without microphone', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: vi.fn().mockRejectedValue({ name: 'NotAllowedError' }) }, configurable: true });
    vi.stubGlobal('MediaRecorder', class { static isTypeSupported = () => true; });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });
  });

  it('shows the scenes and the timeline of Part 2 with its official timings', async () => {
    renderWithApp(<SpeakingTaskPage />, { api: makeApi(), path: '/speaking/task/speaking-p2-001' });
    expect(await screen.findByRole('heading', { name: 'Long turn' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Escena A: A family sits on a blanket/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Escena B/ })).toBeInTheDocument();
    const plan = screen.getByRole('list');
    expect(within(plan).getByText('Tu turno largo').nextSibling).toHaveTextContent('1 minuto');
    expect(within(plan).getByText('Pregunta del compañero').nextSibling).toHaveTextContent('30 s');
  });

  it('explains a denied microphone and lets the part go on without recording, then self-assess with five criteria', { timeout: 20000 }, async () => {
    const api = makeApi();
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar la parte' }));
    expect(await screen.findByRole('region', { name: 'Tu turno largo' })).toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveAccessibleName(/1:00/);

    await user.click(screen.getByRole('button', { name: 'Empezar a grabar' }));
    expect(await screen.findByText('No puedo grabar ahora')).toBeInTheDocument();
    expect(screen.getByText(/No tengo permiso para usar el micrófono/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Seguir sin grabar' }));

    // Without recording the phase just runs.
    await user.click(await screen.findByRole('button', { name: 'Empezar' }));
    await user.click(await screen.findByRole('button', { name: 'Parar' }));
    await user.click(await screen.findByRole('button', { name: 'Siguiente' }));
    expect(await screen.findByRole('region', { name: 'Pregunta del compañero' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Empezar' }));
    await user.click(await screen.findByRole('button', { name: 'Parar' }));
    await user.click(await screen.findByRole('button', { name: 'Terminar la parte' }));

    expect(api.uploadRecording).not.toHaveBeenCalled();
    expect(await screen.findByRole('heading', { name: 'Autoevaluación' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Guardar autoevaluación' }));
    expect(await screen.findByText('Puntúa los cinco criterios')).toBeInTheDocument();
    for (const name of ['Grammar and Vocabulary', 'Discourse Management', 'Pronunciation', 'Interactive Communication', 'Global Achievement']) {
      await user.click(within(screen.getByRole('radiogroup', { name: `Puntuación de ${name}` })).getByRole('radio', { name: '4' }));
    }
    expect(screen.getByText(/Total:/)).toHaveTextContent('48');
    await user.click(screen.getByRole('button', { name: 'Guardar autoevaluación' }));
    await waitFor(() =>
      expect(api.createSpeakingAssessment).toHaveBeenCalledWith({
        taskId: 'speaking-p2-001',
        scores: { grammarVocabulary: 4, discourseManagement: 4, pronunciation: 4, interactiveCommunication: 4, globalAchievement: 4 },
      }),
    );
    expect(await screen.findByText('Autoevaluación guardada')).toBeInTheDocument();
  });
});

describe('SpeakingTaskPage with a microphone', () => {
  const track = { stop: vi.fn() };
  beforeEach(() => {
    class FakeRecorder {
      static isTypeSupported = () => true;
      constructor() {
        this.mimeType = 'audio/webm;codecs=opus';
        this.state = 'inactive';
      }
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['voice'], { type: this.mimeType }) });
        this.onstop?.();
      }
    }
    vi.stubGlobal('MediaRecorder', FakeRecorder);
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [track] })) }, configurable: true });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });
  });

  it('records a phase and uploads the take with its prompt index and duration', { timeout: 20000 }, async () => {
    const api = makeApi();
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar la parte' }));
    await user.click(await screen.findByRole('button', { name: 'Empezar a grabar' }));
    expect(await screen.findByText('Grabando…')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Parar' }));
    await waitFor(() => expect(api.uploadRecording).toHaveBeenCalledTimes(1));
    const [meta, blob] = api.uploadRecording.mock.calls[0];
    expect(meta).toMatchObject({ taskId: 'speaking-p2-001', part: 2, promptIndex: 0 });
    expect(meta.durationMs).toBeGreaterThanOrEqual(0);
    expect(blob).toBeInstanceOf(Blob);
    expect(track.stop).toHaveBeenCalled();
  });

  it('keeps a take that failed to upload and offers to retry', { timeout: 20000 }, async () => {
    const api = makeApi({ uploadRecording: vi.fn().mockRejectedValueOnce(new Error('sin red')).mockResolvedValue({ recording: { id: 2 }, rewards: { xpGained: 0 } }) });
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar la parte' }));
    await user.click(await screen.findByRole('button', { name: 'Empezar a grabar' }));
    await user.click(await screen.findByRole('button', { name: 'Parar' }));
    await user.click(await screen.findByRole('button', { name: 'Siguiente' }));
    await user.click(await screen.findByRole('button', { name: 'Empezar a grabar' }));
    await user.click(await screen.findByRole('button', { name: 'Parar' }));
    await user.click(await screen.findByRole('button', { name: 'Terminar la parte' }));
    expect(await screen.findByText(/no se ha subido/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(api.uploadRecording.mock.calls.length).toBeGreaterThanOrEqual(3));
  });

  it('keeps the preview of a failed take alive while it is shown and revokes it once the take is gone', { timeout: 30000 }, async () => {
    let n = 0;
    const created = [];
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => {
      n += 1;
      created.push(`blob:take-${n}`);
      return `blob:take-${n}`;
    });
    URL.revokeObjectURL = vi.fn();
    try {
      const api = makeApi({ uploadRecording: vi.fn().mockRejectedValueOnce(new Error('sin red')).mockRejectedValueOnce(new Error('sin red')).mockResolvedValue({ recording: { id: 2 }, rewards: { xpGained: 0 } }) });
      const { unmount } = renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
      const user = userEvent.setup();
      await user.click(await screen.findByRole('button', { name: 'Empezar la parte' }));
      await user.click(await screen.findByRole('button', { name: 'Empezar a grabar' }));
      await user.click(await screen.findByRole('button', { name: 'Parar' }));
      await user.click(await screen.findByRole('button', { name: 'Siguiente' }));
      await user.click(await screen.findByRole('button', { name: 'Empezar a grabar' }));
      await user.click(await screen.findByRole('button', { name: 'Parar' }));
      await user.click(await screen.findByRole('button', { name: 'Terminar la parte' }));
      await waitFor(() => expect(created).toHaveLength(2));
      // Two failed takes are on screen: none of their previews may have been revoked.
      expect(URL.revokeObjectURL).not.toHaveBeenCalled();
      // Retrying one removes it: only that preview goes.
      await user.click(screen.getAllByRole('button', { name: 'Reintentar' })[0]);
      await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1));
      expect(URL.revokeObjectURL).toHaveBeenCalledWith(created[0]);
      expect(URL.revokeObjectURL).not.toHaveBeenCalledWith(created[1]);
      unmount();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith(created[1]);
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });
});
