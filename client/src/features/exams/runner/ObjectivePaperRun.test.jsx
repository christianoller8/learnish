import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithApp } from '../../practice/testUtils.jsx';

const mocks = vi.hoisted(() => ({ player: null, voices: null }));

vi.mock('../../../lib/speech/tts.js', () => ({
  buildQueue: (turns, picked, options) => ({ turns, picked, rate: options.rate }),
  createSpeechPlayer: () => mocks.player,
}));
vi.mock('../../../lib/speech/useVoices.js', () => ({ useVoices: () => mocks.voices }));
vi.mock('../../practice/player/TaskBody.jsx', () => ({ TaskBody: () => null }));

const { ObjectivePaperRun } = await import('./ObjectivePaperRun.jsx');

function makePlayer() {
  const resolvers = [];
  return {
    resolvers,
    play: vi.fn(() => new Promise((resolve) => resolvers.push(resolve))),
    stop: vi.fn(() => {
      resolvers.splice(0).forEach((resolve) => resolve('stopped'));
    }),
  };
}

const flush = () => act(async () => {});

const task = { id: 'l2', type: 'listening.p2', title: 'Part 2', instructions: '', script: [{ speaker: 'a', text: 'Hello' }], questions: [{ id: 'l2.1', n: 1, options: ['a', 'b', 'c'] }] };
const session = { id: 5, allowPause: true, answers: {} };
const paper = { paper: 'listening', status: 'in_progress', minutes: 40, timer: { remainingMs: 40 * 60_000, running: true, endsAt: null } };

beforeEach(() => {
  mocks.player = makePlayer();
  mocks.voices = { supported: true, ready: true, picked: { quality: 'en-GB', female: {}, male: {} }, rate: 1 };
});

describe('ObjectivePaperRun (Listening)', () => {
  it('stops the audio while the paper is paused and restarts the current segment from its start on resume', async () => {
    const api = { examTimer: vi.fn(async () => ({ timer: { remainingMs: 1, running: true, endsAt: null } })), saveExamAnswers: vi.fn(async () => ({ saved: 0 })) };
    renderWithApp(<ObjectivePaperRun session={session} paper={paper} tasks={[task]} examTitle="Mock" onSubmit={async () => {}} onAbandon={() => {}} />, { api });
    const user = userEvent.setup();
    await flush();
    expect(mocks.player.play).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Pausar' }));
    await flush();
    expect(mocks.player.stop).toHaveBeenCalled();
    expect(mocks.player.play).toHaveBeenCalledTimes(1);

    await user.click(screen.getAllByRole('button', { name: 'Reanudar' })[0]);
    await flush();
    expect(mocks.player.play).toHaveBeenCalledTimes(2);
    expect(mocks.player.play.mock.calls[1][0].turns).toEqual(task.script);
  });

  it('keeps the question cursor when the paper is paused and resumed in the same segment', async () => {
    const three = { ...task, questions: [1, 2, 3].map((n) => ({ id: `l2.${n}`, n, options: ['a', 'b', 'c'] })) };
    const api = { examTimer: vi.fn(async () => ({ timer: { remainingMs: 1, running: true, endsAt: null } })), saveExamAnswers: vi.fn(async () => ({ saved: 0 })) };
    renderWithApp(<ObjectivePaperRun session={session} paper={paper} tasks={[three]} examTitle="Mock" onSubmit={async () => {}} onAbandon={() => {}} />, { api });
    const user = userEvent.setup();
    await flush();
    await user.click(screen.getByRole('button', { name: /^Pregunta 3,/ }));
    expect(screen.getByRole('button', { name: /^Pregunta 3,/ })).toHaveAttribute('aria-current', 'step');

    await user.click(screen.getByRole('button', { name: 'Pausar' }));
    await flush();
    await user.click(screen.getAllByRole('button', { name: 'Reanudar' })[0]);
    await flush();
    expect(mocks.player.play).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: /^Pregunta 3,/ })).toHaveAttribute('aria-current', 'step');
  });
});
