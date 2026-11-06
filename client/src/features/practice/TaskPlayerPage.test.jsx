import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import TaskPlayerPage from './TaskPlayerPage.jsx';
import { renderWithApp } from './testUtils.jsx';

const album = { pages: [{ id: 'rue.p2', component: 'use-of-english', stickers: [] }, { id: 'rue.p1', component: 'reading', stickers: [] }] };
const gamification = { xp: { total: 120, today: 0 } };

const openCloze = {
  task: {
    id: 'rue-p2-001',
    type: 'rue.p2',
    title: 'A day out',
    instructions: 'Think of the word which best fits each gap.',
    text: ['Mia is looking forward {{1}} seeing her cousins. She has lived here {{2}} 2015. Nobody knew {{3}} to use it.'],
    questions: [
      { id: 'rue-p2-001.1', n: 1 },
      { id: 'rue-p2-001.2', n: 2 },
      { id: 'rue-p2-001.3', n: 3 },
    ],
  },
  progress: { status: 'new', bestScore: null, maxScore: 3, sessions: 0 },
};

const mcq = {
  task: {
    id: 'rue-p1-001',
    type: 'rue.p1',
    title: 'Slow travel',
    instructions: 'Choose the best word.',
    text: ['People like to {{1}} their time and {{2}} a break.'],
    questions: [
      { id: 'rue-p1-001.1', n: 1, options: ['take', 'make', 'spend', 'pass'] },
      { id: 'rue-p1-001.2', n: 2, options: ['have', 'do', 'give', 'put'] },
    ],
  },
  progress: { status: 'new', bestScore: null, maxScore: 2, sessions: 0 },
};

const grade = (id, correct, extra = {}) => ({
  questionId: id,
  attemptId: Number(id.split('.')[1]),
  score: correct ? 1 : 0,
  maxScore: 1,
  correct,
  partial: false,
  isFirstAttempt: true,
  correctAnswer: { text: 'to' },
  acceptedAnswers: [],
  explanationEs: 'Porque sí.',
  canAccept: !correct,
  ...extra,
});

function makeApi(taskData, overrides = {}) {
  return {
    getTask: vi.fn(async () => taskData),
    getAlbum: vi.fn(async () => album),
    getGamification: vi.fn(async () => gamification),
    listTasks: vi.fn(async () => ({ items: [] })),
    createPracticeSession: vi.fn(async () => ({ session: { id: 7 } })),
    submitAnswers: vi.fn(),
    finishPracticeSession: vi.fn(),
    acceptAttempt: vi.fn(),
    flagContent: vi.fn(async () => ({ id: 1 })),
    ...overrides,
  };
}

describe('TaskPlayerPage: written gaps', { timeout: 20000 }, () => {
  it('warns about blank gaps, sends every gap on confirm and shows the grade with an accept button', async () => {
    const api = makeApi(openCloze, {
      submitAnswers: vi.fn(async (_session, answers) => ({
        results: answers.map((a, i) => grade(a.questionId, i === 0, { correctAnswer: { text: 'to' } })),
        rewards: { xpGained: 10 },
      })),
      acceptAttempt: vi.fn(async () => ({ result: grade('rue-p2-001.2', true, { canAccept: false }), rewards: { xpGained: 1 } })),
    });
    renderWithApp(<TaskPlayerPage />, { api, path: '/practice/task/rue-p2-001' });
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Hueco 1'), 'to');
    await user.type(screen.getByLabelText('Hueco 2'), 'since');
    await user.click(screen.getByRole('button', { name: 'Comprobar' }));

    // One gap is blank: the player asks before spending the first attempt.
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/1 hueco sin responder/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Comprobar de todos modos' }));

    await waitFor(() => expect(api.submitAnswers).toHaveBeenCalledTimes(1));
    expect(api.createPracticeSession).toHaveBeenCalledWith({ taskId: 'rue-p2-001', mode: 'practice' });
    expect(api.submitAnswers).toHaveBeenCalledWith(7, [
      { questionId: 'rue-p2-001.1', response: { text: 'to' } },
      { questionId: 'rue-p2-001.2', response: { text: 'since' } },
      { questionId: 'rue-p2-001.3', response: { text: '' } },
    ]);

    expect(await screen.findByRole('button', { name: 'Ver resultados' })).toBeInTheDocument();
    // Gap 2 was wrong: its feedback offers "Marcar mi respuesta como válida".
    await user.click(screen.getByRole('button', { name: 'Pregunta 2, incorrecta' }));
    await user.click(await screen.findByRole('button', { name: 'Marcar mi respuesta como válida' }));
    await waitFor(() => expect(api.acceptAttempt).toHaveBeenCalledWith(2));
  });

  it('sends without asking when every gap is filled', async () => {
    const api = makeApi(openCloze, { submitAnswers: vi.fn(async (_s, answers) => ({ results: answers.map((a) => grade(a.questionId, true)), rewards: { xpGained: 30 } })) });
    renderWithApp(<TaskPlayerPage />, { api, path: '/practice/task/rue-p2-001' });
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Hueco 1'), 'to');
    await user.type(screen.getByLabelText('Hueco 2'), 'since');
    await user.type(screen.getByLabelText('Hueco 3'), 'how');
    await user.click(screen.getByRole('button', { name: 'Comprobar' }));
    await waitFor(() => expect(api.submitAnswers).toHaveBeenCalled());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('TaskPlayerPage: multiple choice', () => {
  it('grades a choice the moment it is picked and marks the right option', async () => {
    const api = makeApi(mcq, {
      submitAnswers: vi.fn(async (_s, answers) => ({
        results: [grade(answers[0].questionId, false, { correctAnswer: { choice: 2 }, canAccept: false })],
        rewards: { xpGained: 0 },
      })),
    });
    renderWithApp(<TaskPlayerPage />, { api, path: '/practice/task/rue-p1-001' });
    const user = userEvent.setup();
    const group = await screen.findByRole('radiogroup', { name: 'Opciones del hueco 1' });
    await user.click(within(group).getByRole('radio', { name: /^A\. take/ }));
    await waitFor(() => expect(api.submitAnswers).toHaveBeenCalledWith(7, [{ questionId: 'rue-p1-001.1', response: { choice: 0 } }]));
    expect(await screen.findByText('No es esa.')).toBeInTheDocument();
    expect(within(group).getByRole('radio', { name: /^C\. spend/ })).toHaveAttribute('aria-checked', 'true');
    // Once graded the options are locked.
    expect(within(group).getByRole('radio', { name: /^A\. take/ })).toHaveAttribute('aria-disabled', 'true');
  });

  it('picks an option with the keyboard', async () => {
    const api = makeApi(mcq, { submitAnswers: vi.fn(async (_s, answers) => ({ results: [grade(answers[0].questionId, true, { correctAnswer: { choice: 1 } })], rewards: { xpGained: 10 } })) });
    renderWithApp(<TaskPlayerPage />, { api, path: '/practice/task/rue-p1-001' });
    const user = userEvent.setup();
    await screen.findByRole('radiogroup', { name: 'Opciones del hueco 1' });
    await user.keyboard('b');
    await waitFor(() => expect(api.submitAnswers).toHaveBeenCalledWith(7, [{ questionId: 'rue-p1-001.1', response: { choice: 1 } }]));
  });
});

describe('TaskPlayerPage: AI generated tasks (R18)', () => {
  const generated = (status = 'active') => ({ ...mcq, origin: 'generated', generated: { status, model: 'claude-opus-5-5', createdAt: 1, topic: null, flagNote: null, warnings: [] } });

  it('marks a generated task as not reviewed', async () => {
    renderWithApp(<TaskPlayerPage />, { api: makeApi(generated()), path: '/practice/task/rue-p1-ai-0001' });
    expect(await screen.findByText('Generado por IA · sin revisar')).toBeInTheDocument();
  });

  it('says it is flagged once the learner flagged it', async () => {
    renderWithApp(<TaskPlayerPage />, { api: makeApi(generated('flagged')), path: '/practice/task/rue-p1-ai-0001' });
    expect(await screen.findByText('Marcado')).toBeInTheDocument();
    expect(screen.queryByText('Generado por IA · sin revisar')).not.toBeInTheDocument();
  });

  it('has no pill on curated content', async () => {
    renderWithApp(<TaskPlayerPage />, { api: makeApi({ ...mcq, origin: 'content', generated: null }), path: '/practice/task/rue-p1-001' });
    await screen.findByRole('radiogroup', { name: 'Opciones del hueco 1' });
    expect(screen.queryByText(/Generado por IA/)).not.toBeInTheDocument();
  });

  it('tells in the results that generated tasks give no sticker and do not count', async () => {
    const api = makeApi(generated(), {
      submitAnswers: vi.fn(async (_s, answers) => ({ results: [grade(answers[0].questionId, true, { correctAnswer: { choice: 0 }, isFirstAttempt: false, canAccept: false })], rewards: { xpGained: 4 } })),
      finishPracticeSession: vi.fn(async () => ({ session: { id: 7, score: 2, maxScore: 2 }, rewards: { xpGained: 2, items: [] } })),
    });
    renderWithApp(<TaskPlayerPage />, { api, path: '/practice/task/rue-p1-ai-0001' });
    const user = userEvent.setup();
    await user.click(within(await screen.findByRole('radiogroup', { name: 'Opciones del hueco 1' })).getByRole('radio', { name: /^A. take/ }));
    await screen.findByText('Correcto.');
    await user.click(screen.getByRole('button', { name: /^Hueco 2/ }));
    await user.click(within(await screen.findByRole('radiogroup', { name: 'Opciones del hueco 2' })).getByRole('radio', { name: /^A\. have/ }));
    await user.click(await screen.findByRole('button', { name: 'Ver resultados' }));
    expect(await screen.findByText('Los ejercicios generados no dan cromo ni cuentan para tus estadísticas.')).toBeInTheDocument();
  });
});

describe('TaskPlayerPage: mini-test mode', () => {
  const miniTest = {
    task: {
      id: 'mt-conditionals',
      type: 'drill',
      title: 'Conditionals',
      instructions: 'Choose the best option.',
      questions: [
        { id: 'mt-conditionals.1', n: 1, format: 'mcq', prompt: 'If I ___ rich, I would travel.', options: ['am', 'were', 'will be'] },
        { id: 'mt-conditionals.2', n: 2, format: 'mcq', prompt: 'She would help if she ___ time.', options: ['has', 'had', 'will have'] },
      ],
    },
    progress: { status: 'new', bestScore: null, maxScore: 2, sessions: 0 },
  };

  it('creates the session in minitest mode and congratulates a pass of 80 % or more', async () => {
    const api = makeApi(miniTest, {
      submitAnswers: vi.fn(async (_s, answers) => ({ results: [grade(answers[0].questionId, true, { correctAnswer: { choice: 1 }, canAccept: false })], rewards: { xpGained: 10 } })),
      finishPracticeSession: vi.fn(async () => ({ session: { id: 7, score: 2, maxScore: 2 }, rewards: { xpGained: 15, items: [{ labelEs: 'Mini-test aprobado', amount: 15 }] } })),
    });
    renderWithApp(<TaskPlayerPage />, { api, path: '/practice/task/mt-conditionals?mode=minitest&return=%2Ftheory%2Fgrammar-conditionals' });
    const user = userEvent.setup();
    const first = await screen.findByRole('radiogroup', { name: 'Opciones de la pregunta 1' });
    await user.click(within(first).getByRole('radio', { name: /^B\. were/ }));
    await user.click(within(screen.getByRole('radiogroup', { name: 'Opciones de la pregunta 2' })).getByRole('radio', { name: /^B\. had/ }));
    await user.click(await screen.findByRole('button', { name: 'Ver resultados' }));
    expect(api.createPracticeSession).toHaveBeenCalledWith({ taskId: 'mt-conditionals', mode: 'minitest' });
    expect(await screen.findByText('Aprobado: has llegado al 80 %')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver a la ficha' })).toHaveAttribute('href', '#/theory/grammar-conditionals');
  });
});

describe('TaskPlayerPage: load errors', () => {
  it('explains a missing task', async () => {
    const { ApiError } = await import('../../lib/api/errors.js');
    const api = makeApi(openCloze, {
      getTask: vi.fn(async () => {
        throw new ApiError(404, 'NOT_FOUND', 'No existe');
      }),
    });
    renderWithApp(<TaskPlayerPage />, { api, path: '/practice/task/nope' });
    expect(await screen.findByText('No encuentro esta tarea')).toBeInTheDocument();
  });
});
