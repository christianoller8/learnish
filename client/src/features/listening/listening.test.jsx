import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildQuestions } from '../practice/answerState.js';
import { AudioPlayer } from './AudioPlayer.jsx';
import { ListeningBody } from './ListeningBody.jsx';
import { Transcript } from './Transcript.jsx';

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

// Two turns, the first one long enough to be read in two fragments.
const longTurn = `${'The first sentence is quite long and keeps going for a while so that it fills a fragment. '.repeat(1).trim()} ${'The second sentence is also long and keeps going so that it needs its own fragment in the queue. Here is one more.'}`;
const longTurns = [
  { speaker: 'Woman', voice: 'female', text: longTurn },
  { speaker: 'Man', voice: 'male', text: 'Thanks for that.' },
];

describe('AudioPlayer: repeat the sentence', () => {
  afterEach(removeSynth);

  it('is disabled until something has sounded, then repeats only the last fragment', async () => {
    const synth = installSynth([hazel]);
    const onActive = vi.fn();
    render(<AudioPlayer turns={longTurns} label="Audio" onActive={onActive} />);
    const repeat = screen.getByRole('button', { name: 'Repetir frase' });
    expect(repeat).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Reproducir el audio' }));
    expect(synth.speak).toHaveBeenCalledTimes(1);
    const firstText = synth.speak.mock.calls[0][0].text;
    expect(onActive).toHaveBeenLastCalledWith({ turnIndex: 0, chunkIndex: 0 });
    expect(screen.getByRole('button', { name: 'Repetir frase' })).toBeEnabled();

    await userEvent.click(screen.getByRole('button', { name: 'Parar el audio' }));
    await userEvent.click(screen.getByRole('button', { name: 'Repetir frase' }));
    expect(synth.speak).toHaveBeenCalledTimes(2);
    expect(synth.speak.mock.calls[1][0].text).toBe(firstText);
    // Only that fragment is queued: when it ends nothing else is spoken.
    synth.speak.mock.calls[1][0].onend();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(synth.speak).toHaveBeenCalledTimes(2);
    expect(onActive).not.toHaveBeenLastCalledWith(null);
  });

  it('continues from the fragment where it stopped, and starts over once it has ended', async () => {
    const synth = installSynth([hazel]);
    render(<AudioPlayer turns={longTurns} label="Audio" />);
    await userEvent.click(screen.getByRole('button', { name: 'Reproducir el audio' }));
    // First fragment ends; after the pause the second one starts.
    synth.speak.mock.calls[0][0].onend();
    await vi.waitFor(() => expect(synth.speak).toHaveBeenCalledTimes(2));
    const secondText = synth.speak.mock.calls[1][0].text;
    await userEvent.click(screen.getByRole('button', { name: 'Parar el audio' }));
    expect(screen.getByText(/Parado en la frase 2 de/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reproducir el audio' }));
    expect(synth.speak.mock.calls.at(-1)[0].text).toBe(secondText);
  });

  it('Shift+R repeats the sentence of the player used last, but not while typing', async () => {
    const synth = installSynth([hazel]);
    render(
      <>
        <AudioPlayer turns={longTurns} label="Audio" />
        <input aria-label="campo" />
      </>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Reproducir el audio' }));
    await userEvent.click(screen.getByRole('button', { name: 'Parar el audio' }));
    const count = synth.speak.mock.calls.length;
    await userEvent.keyboard('{Shift>}R{/Shift}');
    expect(synth.speak).toHaveBeenCalledTimes(count + 1);
    await userEvent.click(screen.getByLabelText('campo'));
    await userEvent.keyboard('{Shift>}R{/Shift}');
    expect(synth.speak).toHaveBeenCalledTimes(count + 1);
  });
});

describe('Transcript highlight', () => {
  it('marks the fragment that sounds with aria-current', () => {
    const script = [{ speaker: 'Woman', text: longTurn }];
    const { rerender } = render(<Transcript script={script} defaultOpen active={{ turnIndex: 0, chunkIndex: 0 }} />);
    const current = document.querySelectorAll('[aria-current="true"]');
    expect(current).toHaveLength(1);
    expect(current[0].textContent).toMatch(/^The first sentence/);
    rerender(<Transcript script={script} defaultOpen active={{ turnIndex: 0, chunkIndex: 1 }} />);
    expect(document.querySelector('[aria-current="true"]').textContent).toMatch(/second sentence/);
    rerender(<Transcript script={script} defaultOpen active={null} />);
    expect(document.querySelector('[aria-current="true"]')).toBeNull();
  });

  it('keeps the whole text readable', () => {
    render(<Transcript script={[{ speaker: 'Man', text: 'Thanks for that.' }]} defaultOpen />);
    expect(screen.getByText('Thanks for that.')).toBeInTheDocument();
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
    expect(screen.queryByRole('button', { name: 'Repetir frase' })).not.toBeInTheDocument();
  });

  it('reports a chosen option', async () => {
    const ctx = base();
    render(<ListeningBody ctx={ctx} />);
    await userEvent.click(screen.getByRole('radio', { name: /B\. The people/ }));
    expect(ctx.setAnswer).toHaveBeenCalledWith('l.1', { choice: 1 });
  });
});
