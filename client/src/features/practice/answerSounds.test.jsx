import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetSoundThrottle } from '../../lib/sound/useSound.js';
import TaskPlayerPage from './TaskPlayerPage.jsx';
import ErrorReviewPage from './review/ErrorReviewPage.jsx';
import { renderWithApp } from './testUtils.jsx';

vi.mock('../../lib/sound/instance.js', () => ({ soundEngine: { play: vi.fn(() => true), unlock: vi.fn() } }));
const { soundEngine } = await import('../../lib/sound/instance.js');

const mcq = {
  task: {
    id: 'rue-p1-001',
    type: 'rue.p1',
    title: 'Slow travel',
    instructions: 'Choose the best word.',
    text: ['People like to {{1}} their time.'],
    questions: [{ id: 'rue-p1-001.1', n: 1, options: ['take', 'make', 'spend', 'pass'] }],
  },
  progress: { status: 'new', bestScore: null, maxScore: 1, sessions: 0 },
};
const grade = (correct, extra = {}) => ({ questionId: 'rue-p1-001.1', attemptId: 1, score: correct ? 1 : 0, maxScore: 1, correct, partial: false, isFirstAttempt: true, correctAnswer: { choice: 2 }, acceptedAnswers: [], explanationEs: 'x', canAccept: false, ...extra });

function playerApi(correct, sounds) {
  return {
    getTask: vi.fn(async () => mcq),
    getProfile: vi.fn(async () => ({ sounds })),
    getAlbum: vi.fn(async () => ({ pages: [] })),
    getGamification: vi.fn(async () => ({ xp: { total: 0, today: 0 } })),
    listTasks: vi.fn(async () => ({ items: [] })),
    createPracticeSession: vi.fn(async () => ({ session: { id: 7 } })),
    submitAnswers: vi.fn(async () => ({ results: [grade(correct)], rewards: { xpGained: 0 } })),
    finishPracticeSession: vi.fn(),
  };
}

beforeEach(() => {
  soundEngine.play.mockClear();
  resetSoundThrottle();
});

describe('answer sounds in the player (R14)', () => {
  it('plays the correct sound when sounds are on', async () => {
    const api = playerApi(true, true);
    renderWithApp(<TaskPlayerPage />, { api, path: '/practice/task/rue-p1-001' });
    await waitFor(() => expect(api.getProfile).toHaveBeenCalled());
    const group = await screen.findByRole('radiogroup', { name: 'Opciones del hueco 1' });
    // Wait for the profile to arrive before answering: the sound is decided at the moment of the answer.
    await waitFor(() => expect(api.getProfile).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    await userEvent.click(within(group).getByRole('radio', { name: /^C\. spend/ }));
    await waitFor(() => expect(soundEngine.play).toHaveBeenCalledWith('correct', expect.anything()));
  });

  it('plays the wrong sound for a miss', async () => {
    const api = playerApi(false, true);
    renderWithApp(<TaskPlayerPage />, { api, path: '/practice/task/rue-p1-001' });
    const group = await screen.findByRole('radiogroup', { name: 'Opciones del hueco 1' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    await userEvent.click(within(group).getByRole('radio', { name: /^A\. take/ }));
    await waitFor(() => expect(soundEngine.play).toHaveBeenCalledWith('wrong', expect.anything()));
  });

  it('is silent when the profile has sounds off (the default)', async () => {
    const api = playerApi(true, false);
    renderWithApp(<TaskPlayerPage />, { api, path: '/practice/task/rue-p1-001' });
    const group = await screen.findByRole('radiogroup', { name: 'Opciones del hueco 1' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    await userEvent.click(within(group).getByRole('radio', { name: /^C\. spend/ }));
    await screen.findByText('Correcto.');
    expect(soundEngine.play).not.toHaveBeenCalled();
  });
});

describe('answer sounds in the error review', () => {
  const queue = {
    items: [{ cardId: 5, box: 2, dueDay: '2026-11-06', reviewMode: 'item', questionId: 'rue-p1-001.1', taskId: 'rue-p1-001', taskType: 'rue.p1', taskTitle: 'Slow travel', context: { kind: 'gap-choice', sentence: 'People like to {{1}} their time.', options: ['take', 'make', 'spend', 'pass'] } }],
  };
  it('plays the grade of the card', async () => {
    const api = {
      getProfile: vi.fn(async () => ({ sounds: true })),
      getErrorQueue: vi.fn(async () => queue),
      answerErrorCard: vi.fn(async () => ({ result: grade(false), card: { retired: false, dueDay: '2026-11-07' }, rewards: { xpGained: 0 } })),
    };
    renderWithApp(<ErrorReviewPage />, { api, path: '/review/errors/play' });
    const group = await screen.findByRole('radiogroup', { name: 'Opciones' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    await userEvent.click(within(group).getByRole('radio', { name: /^A\. take/ }));
    await waitFor(() => expect(soundEngine.play).toHaveBeenCalledWith('wrong', expect.anything()));
  });
});
