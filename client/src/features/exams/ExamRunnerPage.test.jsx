import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { focusManager, onlineManager } from '@tanstack/react-query';
import { act } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { celebrationBus } from '../../lib/celebrations/bus.js';
import { toastStore } from '../../lib/toast/store.js';
import { renderWithApp } from '../practice/testUtils.jsx';
import ExamRunnerPage from './ExamRunnerPage.jsx';

const paper = (name, status, extra = {}) => ({ paper: name, status, minutes: name === 'rue' ? 75 : 40, timer: { remainingMs: (name === 'rue' ? 75 : 40) * 60_000, running: false, endsAt: null }, result: null, ...extra });

const sessionWith = (papers, extra = {}) => ({
  id: 5,
  examId: 'mock-1',
  status: 'in_progress',
  allowPause: false,
  startedAt: 1,
  finishedAt: null,
  currentPaper: papers.find((p) => p.status !== 'submitted')?.paper ?? null,
  papers,
  answers: {},
  overall: { scale: null, grade: null, cefr: null, partialScale: null, partial: true },
  ...extra,
});

const exam = {
  id: 'mock-1',
  title: 'Simulacro completo 1',
  papers: [
    { paper: 'rue', minutes: 75, tasks: ['mock1-rue-p2'] },
    { paper: 'writing', minutes: 80, part1: 'w1', part2Options: ['w2a', 'w2b'] },
    { paper: 'listening', minutes: 40, tasks: ['l1'] },
    { paper: 'speaking', minutes: 14, tasks: ['s1'] },
  ],
};

const p2Task = {
  task: {
    id: 'mock1-rue-p2',
    type: 'rue.p2',
    title: 'Mock open cloze',
    instructions: 'Think of the word which best fits each gap.',
    text: ['She is looking forward {{1}} the trip and knows {{2}} to pack.'],
    questions: [
      { id: 'mock1-rue-p2.1', n: 1 },
      { id: 'mock1-rue-p2.2', n: 2 },
    ],
  },
  progress: {},
};

function makeApi(overrides = {}) {
  const initial = sessionWith([paper('rue', 'pending'), paper('writing', 'pending'), paper('listening', 'pending'), paper('speaking', 'pending')]);
  return {
    getExamSession: vi.fn(async () => ({ session: initial })),
    getExam: vi.fn(async () => ({ exam })),
    getTask: vi.fn(async () => p2Task),
    startExamPaper: vi.fn(async () => ({
      session: sessionWith([paper('rue', 'in_progress', { timer: { remainingMs: 75 * 60_000, running: true, endsAt: Date.now() + 75 * 60_000 } }), paper('writing', 'pending'), paper('listening', 'pending'), paper('speaking', 'pending')]),
    })),
    saveExamAnswers: vi.fn(async () => ({ saved: 1 })),
    examTimer: vi.fn(async () => ({ timer: { remainingMs: 1, running: true, endsAt: null } })),
    submitExamPaper: vi.fn(async () => ({
      session: sessionWith([paper('rue', 'submitted'), paper('writing', 'pending'), paper('listening', 'pending'), paper('speaking', 'pending')]),
      paperResult: { status: 'scored', components: { 'use-of-english': { raw: 1, max: 2 } }, breakdown: [] },
      rewards: { xpGained: 5 },
    })),
    abandonExamSession: vi.fn(async () => ({ session: {} })),
    ...overrides,
  };
}

afterEach(() => vi.restoreAllMocks());

describe('ExamRunnerPage', () => {
  it('introduces the paper, runs it without feedback, saves answers, asks before handing in and shows the paper result', { timeout: 30000 }, async () => {
    const hold = vi.spyOn(celebrationBus, 'holdCelebrations');
    const api = makeApi();
    renderWithApp(<ExamRunnerPage />, { api, path: '/exams/session/5' });
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'Reading and Use of English' })).toBeInTheDocument();
    expect(screen.getByText(/75 minutos/)).toBeInTheDocument();
    expect(hold).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Empezar el paper' }));
    await waitFor(() => expect(api.startExamPaper).toHaveBeenCalledWith(5, 'rue', undefined));

    // The paper runs with the countdown and no explanations.
    expect(await screen.findByRole('timer')).toHaveAccessibleName(/Tiempo del paper: 1:15:00/);
    fireEvent.change(await screen.findByLabelText('Hueco 1'), { target: { value: 'to' } });
    await waitFor(() => expect(api.saveExamAnswers).toHaveBeenCalledWith(5, [{ questionId: 'mock1-rue-p2.1', response: { text: 'to' } }]), { timeout: 3000 });
    expect(screen.queryByText('Correcto.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Entregar paper' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Te queda 1 pregunta sin responder y 75 minutos.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Entregar paper' }));

    await waitFor(() => expect(api.submitExamPaper).toHaveBeenCalledWith(5, 'rue'));
    expect(await screen.findByText('Paper entregado')).toBeInTheDocument();
    expect(screen.getByText('Use of English')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Siguiente paper: Writing' })).toBeInTheDocument();
  });

  it('never reads the session again while a paper runs (reconnect, focus, invalidation, submit)', { timeout: 30000 }, async () => {
    const api = makeApi();
    const { queryClient } = renderWithApp(<ExamRunnerPage />, { api, path: '/exams/session/5' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar el paper' }));
    expect(await screen.findByRole('timer')).toBeInTheDocument();
    await act(async () => {
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      await queryClient.invalidateQueries({ queryKey: ['exam-sessions'] });
    });
    expect(api.getExamSession).toHaveBeenCalledTimes(1);
  });

  it('ignores the question shortcuts while the paper is paused', { timeout: 30000 }, async () => {
    const mcq = { task: { id: 'mock1-rue-p1', type: 'rue.p1', title: 'Mock MCQ', instructions: 'Choose.', text: ['People {{1}} a break.'], questions: [{ id: 'mock1-rue-p1.1', n: 1, options: ['take', 'make', 'spend', 'pass'] }] }, progress: {} };
    const running = sessionWith([paper('rue', 'pending'), paper('writing', 'pending'), paper('listening', 'pending'), paper('speaking', 'pending')], { allowPause: true });
    const api = makeApi({
      getExamSession: vi.fn(async () => ({ session: running })),
      getTask: vi.fn(async () => mcq),
      startExamPaper: vi.fn(async () => ({ session: sessionWith([paper('rue', 'in_progress', { timer: { remainingMs: 75 * 60_000, running: true, endsAt: Date.now() + 75 * 60_000 } }), paper('writing', 'pending'), paper('listening', 'pending'), paper('speaking', 'pending')], { allowPause: true }) })),
    });
    renderWithApp(<ExamRunnerPage />, { api, path: '/exams/session/5' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar el paper' }));
    await user.click(await screen.findByRole('button', { name: 'Pausar' }));
    await screen.findByText('Paper en pausa');
    await user.keyboard('1');
    await user.click(screen.getAllByRole('button', { name: 'Reanudar' })[0]);
    const group = await screen.findByRole('radiogroup', { name: 'Opciones del hueco 1' });
    expect(within(group).getByRole('radio', { name: /^A\. take/ })).toHaveAttribute('aria-checked', 'false');
    await user.keyboard('1');
    expect(within(group).getByRole('radio', { name: /^A\. take/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('releases the celebration hold when the runner closes without going to the report', async () => {
    const api = makeApi();
    const { unmount } = renderWithApp(<ExamRunnerPage />, { api, path: '/exams/session/5' });
    await screen.findByRole('button', { name: 'Empezar el paper' });
    expect(celebrationBus.isHeld()).toBe(true);
    unmount();
    expect(celebrationBus.isHeld()).toBe(false);
  });

  it('brings a paper that was running back paused and resumes it', async () => {
    const running = sessionWith([paper('rue', 'in_progress', { timer: { remainingMs: 31 * 60_000, running: false, endsAt: null } }), paper('writing', 'pending'), paper('listening', 'pending'), paper('speaking', 'pending')]);
    const api = makeApi({ getExamSession: vi.fn(async () => ({ session: running })) });
    renderWithApp(<ExamRunnerPage />, { api, path: '/exams/session/5' });
    expect(await screen.findByText(/Estaba en marcha: te quedan 31:00/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reanudar el paper' }));
    await waitFor(() => expect(api.startExamPaper).toHaveBeenCalledWith(5, 'rue', undefined));
  });

  it('settles a paper the server still counts as running before showing the resume screen', async () => {
    const running = sessionWith([paper('rue', 'in_progress', { timer: { remainingMs: 31 * 60_000, running: true, endsAt: Date.now() + 31 * 60_000 } }), paper('writing', 'pending'), paper('listening', 'pending'), paper('speaking', 'pending')]);
    const api = makeApi({
      getExamSession: vi.fn(async () => ({ session: running })),
      examTimer: vi.fn(async () => ({ timer: { remainingMs: 30 * 60_000, running: false, endsAt: null } })),
    });
    renderWithApp(<ExamRunnerPage />, { api, path: '/exams/session/5' });
    expect(await screen.findByText(/Estaba en marcha: te quedan 30:00/)).toBeInTheDocument();
    expect(screen.queryByText(/te quedan 31:00/)).not.toBeInTheDocument();
    expect(api.examTimer).toHaveBeenCalledTimes(1);
    expect(api.examTimer).toHaveBeenCalledWith(5, 'settle');
    await userEvent.click(screen.getByRole('button', { name: 'Reanudar el paper' }));
    await waitFor(() => expect(api.startExamPaper).toHaveBeenCalledWith(5, 'rue', undefined));
    expect(api.examTimer).not.toHaveBeenCalledWith(5, 'settle', expect.anything());
  });

  it('in practice mode drops into the paused state with the server time when a heartbeat reports the timer stopped', { timeout: 30000 }, async () => {
    const practice = sessionWith([paper('rue', 'pending'), paper('writing', 'pending'), paper('listening', 'pending'), paper('speaking', 'pending')], { allowPause: true });
    const api = makeApi({
      getExamSession: vi.fn(async () => ({ session: practice })),
      startExamPaper: vi.fn(async () => ({ session: sessionWith([paper('rue', 'in_progress', { timer: { remainingMs: 75 * 60_000, running: true, endsAt: Date.now() + 75 * 60_000 } }), paper('writing', 'pending'), paper('listening', 'pending'), paper('speaking', 'pending')], { allowPause: true }) })),
      examTimer: vi.fn(async (_id, action) => ({ timer: { remainingMs: 20 * 60_000, running: action === 'resume', endsAt: null } })),
    });
    renderWithApp(<ExamRunnerPage />, { api, path: '/exams/session/5' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar el paper' }));
    expect(await screen.findByRole('timer')).toHaveAccessibleName(/Tiempo del paper: 1:15:00/);
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    state.mockRestore();
    expect(api.examTimer).toHaveBeenCalledWith(5, 'heartbeat', { keepalive: true });
    expect(await screen.findByText('Paper en pausa')).toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveAccessibleName(/Tiempo del paper: 20:00/);
    await user.click(screen.getAllByRole('button', { name: 'Reanudar' })[0]);
    await waitFor(() => expect(api.examTimer).toHaveBeenCalledWith(5, 'resume'));
    await waitFor(() => expect(screen.queryByText('Paper en pausa')).not.toBeInTheDocument());
  });

  it('resumes an exam-mode paper through start when a heartbeat reports the timer stopped', { timeout: 30000 }, async () => {
    const resumed = sessionWith([paper('rue', 'in_progress', { timer: { remainingMs: 20 * 60_000, running: true, endsAt: Date.now() + 20 * 60_000 } }), paper('writing', 'pending'), paper('listening', 'pending'), paper('speaking', 'pending')]);
    const api = makeApi({
      examTimer: vi.fn(async () => ({ timer: { remainingMs: 20 * 60_000, running: false, endsAt: null } })),
    });
    renderWithApp(<ExamRunnerPage />, { api, path: '/exams/session/5' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar el paper' }));
    expect(await screen.findByRole('timer')).toHaveAccessibleName(/Tiempo del paper: 1:15:00/);
    expect(screen.queryByRole('button', { name: 'Pausar' })).not.toBeInTheDocument();
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    state.mockRestore();
    expect(await screen.findByText('Paper en pausa')).toBeInTheDocument();
    api.startExamPaper.mockClear();
    api.startExamPaper.mockResolvedValueOnce({ session: resumed });
    await user.click(screen.getAllByRole('button', { name: 'Reanudar' })[0]);
    await waitFor(() => expect(api.startExamPaper).toHaveBeenCalledWith(5, 'rue'));
    expect(api.examTimer).not.toHaveBeenCalledWith(5, 'resume');
    await waitFor(() => expect(screen.queryByText('Paper en pausa')).not.toBeInTheDocument());
    expect(screen.getByRole('timer')).toHaveAccessibleName(/Tiempo del paper: 20:00/);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1300));
    });
    expect(screen.getByRole('timer')).toHaveAccessibleName(/Tiempo del paper: 19:5\d/);
  });

  it('shows an error and stays paused when resuming an exam-mode paper fails', { timeout: 30000 }, async () => {
    const api = makeApi({
      examTimer: vi.fn(async () => ({ timer: { remainingMs: 20 * 60_000, running: false, endsAt: null } })),
    });
    renderWithApp(<ExamRunnerPage />, { api, path: '/exams/session/5' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar el paper' }));
    await screen.findByRole('timer');
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    state.mockRestore();
    await screen.findByText('Paper en pausa');
    api.startExamPaper.mockRejectedValueOnce(new Error('boom'));
    await user.click(screen.getAllByRole('button', { name: 'Reanudar' })[0]);
    await waitFor(() => expect(toastStore.getSnapshot().some((t) => t.title === 'No he podido reanudar')).toBe(true));
    expect(screen.getByText('Paper en pausa')).toBeInTheDocument();
  });

  it('still shows the resume screen with the last known time when settling the timer fails', async () => {
    const running = sessionWith([paper('rue', 'in_progress', { timer: { remainingMs: 31 * 60_000, running: true, endsAt: Date.now() + 31 * 60_000 } }), paper('writing', 'pending'), paper('listening', 'pending'), paper('speaking', 'pending')]);
    const api = makeApi({
      getExamSession: vi.fn(async () => ({ session: running })),
      examTimer: vi.fn(async () => {
        throw new Error('offline');
      }),
    });
    renderWithApp(<ExamRunnerPage />, { api, path: '/exams/session/5' });
    expect(await screen.findByText(/Estaba en marcha: te quedan 31:00/)).toBeInTheDocument();
    expect(api.examTimer).toHaveBeenCalledWith(5, 'settle');
    expect(screen.getByRole('button', { name: 'Reanudar el paper' })).toBeInTheDocument();
  });

  it('ignores a heartbeat answer that arrives after a local pause and resume', { timeout: 30000 }, async () => {
    const practice = sessionWith([paper('rue', 'pending'), paper('writing', 'pending'), paper('listening', 'pending'), paper('speaking', 'pending')], { allowPause: true });
    let answerHeartbeat = () => {};
    const api = makeApi({
      getExamSession: vi.fn(async () => ({ session: practice })),
      startExamPaper: vi.fn(async () => ({ session: sessionWith([paper('rue', 'in_progress', { timer: { remainingMs: 75 * 60_000, running: true, endsAt: Date.now() + 75 * 60_000 } }), paper('writing', 'pending'), paper('listening', 'pending'), paper('speaking', 'pending')], { allowPause: true }) })),
      examTimer: vi.fn((_id, action) =>
        action === 'heartbeat'
          ? new Promise((resolve) => {
              answerHeartbeat = () => resolve({ timer: { remainingMs: 20 * 60_000, running: false, endsAt: null } });
            })
          : Promise.resolve({ timer: { remainingMs: 75 * 60_000, running: action === 'resume', endsAt: null } }),
      ),
    });
    renderWithApp(<ExamRunnerPage />, { api, path: '/exams/session/5' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar el paper' }));
    await screen.findByRole('timer');
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    state.mockRestore();
    await waitFor(() => expect(api.examTimer).toHaveBeenCalledWith(5, 'heartbeat', { keepalive: true }));

    await user.click(screen.getByRole('button', { name: 'Pausar' }));
    await screen.findByText('Paper en pausa');
    await user.click(screen.getAllByRole('button', { name: 'Reanudar' })[0]);
    await waitFor(() => expect(screen.queryByText('Paper en pausa')).not.toBeInTheDocument());

    await act(async () => answerHeartbeat());
    expect(screen.queryByText('Paper en pausa')).not.toBeInTheDocument();
    expect(screen.getByRole('timer')).not.toHaveAccessibleName(/Tiempo del paper: 20:00/);
  });

  it('makes you choose the Part 2 task before Writing starts', async () => {
    const writing = sessionWith([paper('rue', 'submitted'), paper('writing', 'pending'), paper('listening', 'pending'), paper('speaking', 'pending')]);
    const api = makeApi({
      getExamSession: vi.fn(async () => ({ session: writing })),
      getTask: vi.fn(async (id) => ({ task: { id, type: 'writing.p2', genre: id === 'w2a' ? 'article' : 'email', context: `Context of ${id}`, title: id }, progress: {} })),
    });
    renderWithApp(<ExamRunnerPage />, { api, path: '/exams/session/5' });
    const start = await screen.findByRole('button', { name: 'Empezar el paper' });
    expect(start).toBeDisabled();
    const group = screen.getByRole('radiogroup', { name: 'Tarea de la Parte 2' });
    await userEvent.click(await within(group).findByRole('radio', { name: /Email/ }));
    expect(start).toBeEnabled();
    await userEvent.click(start);
    await waitFor(() => expect(api.startExamPaper).toHaveBeenCalledWith(5, 'writing', { part2TaskId: 'w2b' }));
  });

  it('abandons the session after confirming and goes back to the list', async () => {
    const api = makeApi();
    renderWithApp(<ExamRunnerPage />, { api, path: '/exams/session/5' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Empezar el paper' }));
    await user.click(await screen.findByRole('button', { name: 'Abandonar el simulacro' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Abandonar' }));
    await waitFor(() => expect(api.abandonExamSession).toHaveBeenCalledWith(5));
    await waitFor(() => expect(window.location.hash).toBe('#/exams'));
  });

  it('explains a missing session', async () => {
    const { ApiError } = await import('../../lib/api/errors.js');
    const api = makeApi({
      getExamSession: vi.fn(async () => {
        throw new ApiError(404, 'NOT_FOUND', 'No existe');
      }),
    });
    renderWithApp(<ExamRunnerPage />, { api, path: '/exams/session/99' });
    expect(await screen.findByText('No encuentro este simulacro')).toBeInTheDocument();
  });
});
