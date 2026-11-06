import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildQuestions } from '../practice/answerState.js';
import { AudioPlayer } from './AudioPlayer.jsx';
import { ListeningBody } from './ListeningBody.jsx';

class FakeUtterance {
  constructor(text) {
    this.text = text;
  }
}

function installSynth(voices) {
  const synth = {
    getVoices: () => voices,
    speak: vi.fn(),
    cancel: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: FakeUtterance, configurable: true });
  Object.defineProperty(globalThis, 'speechSynthesis', { value: synth, configurable: true });
  Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { value: FakeUtterance, configurable: true });
  return synth;
}
function removeSynth() {
  for (const target of [window, globalThis]) {
    Object.defineProperty(target, 'speechSynthesis', { value: undefined, configurable: true });
    Object.defineProperty(target, 'SpeechSynthesisUtterance', { value: undefined, configurable: true });
  }
}

const turns = [{ speaker: 'Woman', voice: 'female', text: 'Hello. How are you?' }];
const hazel = { name: 'Microsoft Hazel - English (United Kingdom)', lang: 'en-GB', voiceURI: 'hazel' };

describe('AudioPlayer', () => {
  afterEach(removeSynth);

  it('speaks the script with the picked voice when play is pressed, and stops on demand', async () => {
    const synth = installSynth([hazel]);
    render(<AudioPlayer turns={turns} label="Extracto 1" />);
    await userEvent.click(screen.getByRole('button', { name: 'Reproducir el audio' }));
    expect(synth.speak).toHaveBeenCalledTimes(1);
    const utterance = synth.speak.mock.calls[0][0];
    expect(utterance.voice).toBe(hazel);
    expect(utterance.lang).toBe('en-GB');
    expect(await screen.findByText(/Frase 1 de/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Parar el audio' }));
    expect(synth.cancel).toHaveBeenCalled();
  });

  it('explains how to install a voice when there is no English voice', () => {
    installSynth([{ name: 'Microsoft Helena', lang: 'es-ES', voiceURI: 'helena' }]);
    render(<AudioPlayer turns={turns} />);
    expect(screen.getByText('No encuentro ninguna voz inglesa')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reproducir el audio' })).toBeDisabled();
  });

  it('degrades without speechSynthesis', () => {
    removeSynth();
    render(<AudioPlayer turns={turns} />);
    expect(screen.getByText('Tu navegador no puede leer en voz alta')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reproducir el audio' })).toBeDisabled();
  });
});

describe('ListeningBody', () => {
  beforeEach(() => installSynth([hazel]));
  afterEach(removeSynth);

  const task = {
    type: 'listening.p4',
    instructions: 'You will hear an interview.',
    script: [{ speaker: 'Interviewer', voice: 'female', text: 'Tell me about your trip.' }],
    questions: [{ id: 'l.1', n: 1, stem: 'What did she enjoy most?', options: ['The food', 'The people', 'The weather'] }],
  };
  const base = (extra = {}) => ({
    task,
    questions: buildQuestions(task),
    answers: {},
    results: {},
    xp: {},
    current: 0,
    setCurrent: vi.fn(),
    setAnswer: vi.fn(),
    readOnly: false,
    showFeedback: true,
    mode: 'practice',
    ...extra,
  });

  it('offers the audio in practice and hides the transcript until the question is graded', () => {
    render(<ListeningBody ctx={base()} />);
    expect(screen.getByRole('group', { name: 'Audio de la parte' })).toBeInTheDocument();
    expect(screen.queryByText('Ver la transcripción completa')).not.toBeInTheDocument();
  });

  it('shows the transcript after answering', () => {
    const result = { questionId: 'l.1', attemptId: 1, score: 1, maxScore: 1, correct: true, partial: false, isFirstAttempt: true, correctAnswer: { choice: 1 }, acceptedAnswers: [], explanationEs: 'Dice que...', canAccept: false };
    render(<ListeningBody ctx={base({ results: { 'l.1': result }, answers: { 'l.1': { choice: 1 } } })} />);
    expect(screen.getByText('Ver la transcripción completa')).toBeInTheDocument();
  });

  it('has no controls and no transcript in a mock exam', () => {
    const result = { questionId: 'l.1', attemptId: 1, score: 1, maxScore: 1, correct: true, partial: false, isFirstAttempt: true, correctAnswer: { choice: 1 }, acceptedAnswers: [], explanationEs: 'x', canAccept: false };
    render(<ListeningBody ctx={base({ mode: 'exam', showFeedback: false, results: { 'l.1': result } })} />);
    expect(screen.queryByRole('group', { name: 'Audio de la parte' })).not.toBeInTheDocument();
    expect(screen.queryByText('Ver la transcripción completa')).not.toBeInTheDocument();
  });

  it('reports a chosen option', async () => {
    const ctx = base();
    render(<ListeningBody ctx={ctx} />);
    await userEvent.click(screen.getByRole('radio', { name: /B\. The people/ }));
    expect(ctx.setAnswer).toHaveBeenCalledWith('l.1', { choice: 1 });
  });
});
