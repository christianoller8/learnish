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
      { caption: 'A family having a picnic', description: 'A family sits on a blanket.', keywords: ['family'] },
      { caption: 'Two friends cycling', description: 'Two friends ride bicycles.', keywords: ['friends'] },
    ],
    question: 'Why might the people have chosen to spend time in these places?',
    followUp: 'Which of these activities would you prefer?',
  },
  progress: {},
};

const words = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');
const transcript = (text, extra = {}) => ({ text, lang: 'en-GB', engine: 'web-speech', edited: false, confidence: 0.9, wordCount: text.split(/\s+/).length, savedAt: 1, ...extra });
const recording = (id, extra = {}) => ({ id, promptIndex: 0, durationMs: 30_000, createdAt: id * 1000, transcript: null, ...extra });
const ai = { configured: true, consent: true, dailyLimit: 10, usedToday: 1, costEstimateUsd: '0,05–0,15', features: [{ id: 'speaking', labelEs: 'Speaking', model: 'claude-opus-5-5', dailyLimit: 10, usedToday: 1, costEstimateUsd: '0,05–0,15' }] };

const feedback = {
  scores: {
    grammarVocabulary: { score: 4, justificationEs: 'Buen rango de vocabulario.' },
    discourseManagement: { score: 3, justificationEs: 'Ideas ordenadas.' },
    interactiveCommunication: { score: 4, justificationEs: 'Reaccionas bien.' },
    globalAchievement: { score: 4, justificationEs: 'Cumples la tarea.' },
  },
  overallEs: 'Buen trabajo en general.',
  strengthsEs: ['Vocabulario variado'],
  improvementsEs: ['Alarga más las respuestas'],
  corrections: [{ original: 'I am agree', corrected: 'I agree', explanationEs: 'No se usa «am» con agree.', category: 'grammar' }],
  usefulLanguage: [{ phrase: 'What strikes me is', whenEs: 'Para introducir una impresión.' }],
  taskAchievementEs: 'Comparas las dos fotos.',
  transcriptCaveatEs: 'La pronunciación no se evalúa.',
};
const record = { id: 3, taskId: 'speaking-p2-001', recordingIds: [5], transcripts: [{ recordingId: 5, promptIndex: 0, text: words(25), wordCount: 25 }], feedback, model: 'claude-opus-5-5', createdAt: 1_700_000_000_000 };

function makeApi(overrides = {}) {
  return {
    getTask: vi.fn(async () => p2),
    getProfile: vi.fn(async () => ({ speechConsent: false, aiConsent: true })),
    getAiSettings: vi.fn(async () => ai),
    listRecordings: vi.fn(async () => ({ items: [] })),
    listSpeakingFeedback: vi.fn(async () => ({ items: [] })),
    recordingAudioUrl: (id) => `/api/speaking/recordings/${id}/audio`,
    uploadRecording: vi.fn(async () => ({ recording: { id: 5 }, rewards: { xpGained: 5 } })),
    saveRecordingTranscript: vi.fn(async () => ({ recording: {} })),
    updateProfile: vi.fn(async () => ({})),
    requestSpeakingFeedback: vi.fn(async () => ({ feedback: record })),
    deleteRecording: vi.fn(async () => null),
    ...overrides,
  };
}

/** Browser recording double: `stop()` hands the blob over at once. */
function installRecorder() {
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
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: vi.fn() }] })) }, configurable: true });
}

/** `SpeechRecognition` double that remembers its instances; `stop()` ends the session like a browser does. */
function installRecognition({ endsOnStop = true } = {}) {
  const instances = [];
  class FakeRecognition {
    constructor() {
      instances.push(this);
    }
    start() {}
    stop() {
      if (endsOnStop) setTimeout(() => this.onend?.(), 0);
    }
    abort() {}
  }
  vi.stubGlobal('webkitSpeechRecognition', FakeRecognition);
  return instances;
}
const heard = (instance, text, confidence = 0.9) => instance.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: text, confidence }], { isFinal: true })] });

afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
  Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });
});

describe('Speaking transcription: consent and recognition', () => {
  beforeEach(installRecorder);

  it('asks for its own consent before the first take and goes on once it is given', { timeout: 30000 }, async () => {
    installRecognition();
    const api = makeApi();
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar la parte' }));
    const dialog = await screen.findByRole('dialog', { name: '¿Transcribir lo que dices?' });
    expect(within(dialog).getByText(/Microsoft en Edge, Google en Chrome/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Activar la transcripción' }));
    await waitFor(() => expect(api.updateProfile).toHaveBeenCalledWith({ speechConsent: true }));
    expect(await screen.findByRole('region', { name: 'Tu turno largo' })).toBeInTheDocument();
  });

  it('goes on without transcription when the learner says "Ahora no", and says how to continue', { timeout: 30000 }, async () => {
    installRecognition();
    renderWithApp(<SpeakingTaskPage />, { api: makeApi(), path: '/speaking/task/speaking-p2-001' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar la parte' }));
    await user.click(await screen.findByRole('button', { name: 'Ahora no' }));
    expect(await screen.findByRole('region', { name: 'Tu turno largo' })).toBeInTheDocument();
    expect(screen.getByText(/La transcripción automática no está disponible/)).toBeInTheDocument();
  });

  it('does not ask while the profile is still loading or failed', { timeout: 30000 }, async () => {
    installRecognition();
    const api = makeApi({ getProfile: vi.fn(() => new Promise(() => {})) });
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar la parte' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Tu turno largo' })).toBeInTheDocument();
  });

  it('remembers "Ahora no" for the session: a second visit does not ask again', { timeout: 30000 }, async () => {
    installRecognition();
    const first = renderWithApp(<SpeakingTaskPage />, { api: makeApi(), path: '/speaking/task/speaking-p2-001' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar la parte' }));
    await user.click(await screen.findByRole('button', { name: 'Ahora no' }));
    expect(sessionStorage.getItem('learnish.speech.declined')).toBe('1');
    first.unmount();
    renderWithApp(<SpeakingTaskPage />, { api: makeApi(), path: '/speaking/task/speaking-p2-001' });
    await user.click(await screen.findByRole('button', { name: 'Empezar la parte' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Tu turno largo' })).toBeInTheDocument();
  });

  it('does not ask again once consent is saved: it transcribes the take and stores the text with its confidence', { timeout: 30000 }, async () => {
    const instances = installRecognition();
    const api = makeApi({ getProfile: vi.fn(async () => ({ speechConsent: true, aiConsent: true })) });
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar la parte' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Empezar a grabar' }));
    await waitFor(() => expect(instances).toHaveLength(1));
    expect(instances[0]).toMatchObject({ lang: 'en-GB', continuous: true, interimResults: true });
    heard(instances[0], 'Both pictures show people outdoors.', 0.8);
    await user.click(await screen.findByRole('button', { name: 'Parar' }));
    await waitFor(() => expect(api.uploadRecording).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(api.saveRecordingTranscript).toHaveBeenCalledWith(5, { text: 'Both pictures show people outdoors.', lang: 'en-GB', engine: 'web-speech', edited: false, confidence: 0.8 }),
    );
  });

  it('keeps "Siguiente" disabled while the recognition delivers its last words, then uploads the take', { timeout: 30000 }, async () => {
    installRecognition({ endsOnStop: false });
    const api = makeApi({ getProfile: vi.fn(async () => ({ speechConsent: true })) });
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar la parte' }));
    await user.click(await screen.findByRole('button', { name: 'Empezar a grabar' }));
    await user.click(await screen.findByRole('button', { name: 'Parar' }));
    expect(await screen.findByRole('button', { name: 'Siguiente' })).toBeDisabled();
    expect(api.uploadRecording).not.toHaveBeenCalled();
    await waitFor(() => expect(api.uploadRecording).toHaveBeenCalledTimes(1), { timeout: 5000 });
  });

  it('uploads the take without a transcript when nothing was heard', { timeout: 30000 }, async () => {
    installRecognition();
    const api = makeApi({ getProfile: vi.fn(async () => ({ speechConsent: true })) });
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar la parte' }));
    await user.click(await screen.findByRole('button', { name: 'Empezar a grabar' }));
    await user.click(await screen.findByRole('button', { name: 'Parar' }));
    await waitFor(() => expect(api.uploadRecording).toHaveBeenCalledTimes(1));
    expect(api.saveRecordingTranscript).not.toHaveBeenCalled();
  });

  it('falls back to manual mode when the browser has no recognition', { timeout: 30000 }, async () => {
    const api = makeApi();
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar la parte' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText(/La transcripción automática no está disponible. Puedes grabar y autoevaluarte como siempre/)).toBeInTheDocument();
  });
});

describe('Speaking transcription: editing', () => {
  it('types the text of a take by hand (manual engine)', async () => {
    const api = makeApi({ listRecordings: vi.fn(async () => ({ items: [recording(5)] })) });
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    const user = userEvent.setup();
    const box = await screen.findByLabelText('Escribe lo que has dicho');
    const save = screen.getByRole('button', { name: 'Guardar transcripción' });
    expect(save).toBeDisabled();
    await user.type(box, 'I would rather go cycling');
    await user.click(save);
    await waitFor(() => expect(api.saveRecordingTranscript).toHaveBeenCalledWith(5, { text: 'I would rather go cycling', lang: 'en-GB', engine: 'manual', edited: false, confidence: null }));
  });

  it('marks an automatic transcript as edited when it is corrected', async () => {
    const api = makeApi({ listRecordings: vi.fn(async () => ({ items: [recording(5, { transcript: transcript('I think the first photo show a family') })] })) });
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    const user = userEvent.setup();
    const box = await screen.findByLabelText(/^Transcripción/);
    expect(screen.getByText(/Corrige solo lo que el reconocimiento entendió mal/)).toBeInTheDocument();
    await user.clear(box);
    await user.type(box, 'I think the first photo shows a family');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() =>
      expect(api.saveRecordingTranscript).toHaveBeenCalledWith(5, { text: 'I think the first photo shows a family', lang: 'en-GB', engine: 'web-speech', edited: true, confidence: 0.9 }),
    );
  });
});

describe('Speaking feedback with AI', () => {
  const longTake = recording(5, { transcript: transcript(words(25)) });

  it('asks for the feedback with the latest takes that have a transcript and shows the four criteria plus the fixed pronunciation row', async () => {
    let items = [];
    const api = makeApi({
      listRecordings: vi.fn(async () => ({ items: [recording(4), longTake] })),
      listSpeakingFeedback: vi.fn(async () => ({ items })),
      requestSpeakingFeedback: vi.fn(async () => {
        items = [record];
        return { feedback: record };
      }),
    });
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Feedback con IA' }));
    await waitFor(() => expect(api.requestSpeakingFeedback).toHaveBeenCalledWith({ taskId: 'speaking-p2-001', recordingIds: [5] }));
    expect(await screen.findByText('Buen rango de vocabulario.')).toBeInTheDocument();
    for (const name of ['Grammar and Vocabulary', 'Discourse Management', 'Interactive Communication', 'Global Achievement']) {
      expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    }
    expect(screen.getByText(/no se evalúa a partir de un texto/)).toBeInTheDocument();
    expect(screen.getByText('Pronunciation')).toBeInTheDocument();
    expect(screen.getByText('I agree')).toBeInTheDocument();
    expect(screen.getByText('What strikes me is')).toBeInTheDocument();
    expect(screen.getByText('La pronunciación no se evalúa.')).toBeInTheDocument();
  });

  it('asks for at least 20 words before enabling the button', async () => {
    const api = makeApi({ listRecordings: vi.fn(async () => ({ items: [recording(5, { transcript: transcript(words(8)) })] })) });
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    expect(await screen.findByText(/Hacen falta al menos 20 palabras en total: llevas 8/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Feedback con IA' })).toBeDisabled();
  });

  it('explains a missing key and links to Settings', async () => {
    const api = makeApi({ getAiSettings: vi.fn(async () => ({ ...ai, configured: false })), listRecordings: vi.fn(async () => ({ items: [longTake] })) });
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    expect(await screen.findByText('Falta tu clave de Anthropic')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a Ajustes' })).toHaveAttribute('href', '#/settings');
  });

  it('asks for the AI consent with a switch', async () => {
    const api = makeApi({ getAiSettings: vi.fn(async () => ({ ...ai, consent: false })), listRecordings: vi.fn(async () => ({ items: [longTake] })) });
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    await userEvent.click(await screen.findByRole('switch', { name: /Doy mi consentimiento para enviar mis transcripciones/ }));
    await waitFor(() => expect(api.updateProfile).toHaveBeenCalledWith({ aiConsent: true }));
  });

  it('shows the server failure with the daily limit message', async () => {
    const { ApiError } = await import('../../lib/api/errors.js');
    const api = makeApi({
      listRecordings: vi.fn(async () => ({ items: [longTake] })),
      requestSpeakingFeedback: vi.fn(async () => {
        throw new ApiError(429, 'AI_DAILY_LIMIT', 'límite');
      }),
    });
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    await userEvent.click(await screen.findByRole('button', { name: 'Feedback con IA' }));
    expect(await screen.findByText(/límite de 10 feedbacks de Speaking/)).toBeInTheDocument();
  });

  it('keeps the earlier feedback in a collapsed history', async () => {
    const older = { ...record, id: 2, createdAt: 1_690_000_000_000 };
    const api = makeApi({ listRecordings: vi.fn(async () => ({ items: [longTake] })), listSpeakingFeedback: vi.fn(async () => ({ items: [record, older] })) });
    renderWithApp(<SpeakingTaskPage />, { api, path: '/speaking/task/speaking-p2-001' });
    expect(await screen.findByText('Feedback anterior')).toBeInTheDocument();
    expect(screen.getAllByText('Buen trabajo en general.')).toHaveLength(2);
  });
});
