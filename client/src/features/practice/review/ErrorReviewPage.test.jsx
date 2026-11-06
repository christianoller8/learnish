import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { addDays, dayKey } from '../../../lib/utils/dates.js';
import { renderWithApp } from '../testUtils.jsx';
import ErrorReviewPage, { nextReviewText } from './ErrorReviewPage.jsx';

describe('nextReviewText', () => {
  it('says when the card comes back, or that it is retired', () => {
    expect(nextReviewText({ retired: true, dueDay: '2026-11-10' }, '2026-11-06')).toBe('Retirada: ya no volverá.');
    expect(nextReviewText({ retired: false, dueDay: '2026-11-06' }, '2026-11-06')).toBe('Vuelve hoy.');
    expect(nextReviewText({ retired: false, dueDay: '2026-11-07' }, '2026-11-06')).toBe('Vuelve mañana.');
    expect(nextReviewText({ retired: false, dueDay: '2026-11-09' }, '2026-11-06')).toBe('Vuelve en 3 días.');
    expect(nextReviewText(null, '2026-11-06')).toBe('');
  });
});

const grade = (extra = {}) => ({
  questionId: 'rue-p2-001.3',
  attemptId: 9,
  score: 1,
  maxScore: 1,
  correct: true,
  partial: false,
  isFirstAttempt: false,
  correctAnswer: { text: 'how' },
  acceptedAnswers: [],
  explanationEs: 'Se usa *how to* + infinitivo.',
  canAccept: false,
  ...extra,
});

const queue = {
  items: [
    {
      cardId: 5,
      box: 2,
      dueDay: '2026-11-06',
      reviewMode: 'item',
      questionId: 'rue-p2-001.3',
      taskId: 'rue-p2-001',
      taskType: 'rue.p2',
      taskTitle: 'A day out',
      context: { kind: 'gap-text', sentence: 'Her aunt never knew {{3}} to use the new camera.' },
    },
    {
      cardId: 6,
      box: 1,
      dueDay: '2026-11-06',
      reviewMode: 'task',
      questionId: 'rue-p5-001.2',
      taskId: 'rue-p5-001',
      taskType: 'rue.p5',
      taskTitle: 'From accountant to baker',
      context: null,
    },
  ],
};

describe('ErrorReviewPage', () => {
  it('answers a single gap with its context and tells when it comes back', async () => {
    const api = {
      getErrorQueue: vi.fn(async () => queue),
      answerErrorCard: vi.fn(async () => ({ result: grade(), card: { box: 3, dueDay: addDays(dayKey(), 3), retired: false }, rewards: { xpGained: 3 } })),
    };
    renderWithApp(<ErrorReviewPage />, { api, path: '/review/errors/play' });
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Hueco 3'), 'how');
    await user.click(screen.getByRole('button', { name: 'Comprobar' }));
    await waitFor(() => expect(api.answerErrorCard).toHaveBeenCalledWith(5, { text: 'how' }));
    expect(await screen.findByText('Vuelve en 3 días.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeInTheDocument();
  });

  it('opens whole tasks for reading and listening errors in review mode', async () => {
    const api = { getErrorQueue: vi.fn(async () => ({ items: [queue.items[1]] })), answerErrorCard: vi.fn() };
    renderWithApp(<ErrorReviewPage />, { api, path: '/review/errors/play' });
    const link = await screen.findByRole('link', { name: /Abrir «From accountant to baker»/ });
    expect(link).toHaveAttribute('href', '#/practice/task/rue-p5-001?mode=review&return=%2Freview%2Ferrors%2Fplay');
  });

  it('shows an empty state with nothing due', async () => {
    renderWithApp(<ErrorReviewPage />, { api: { getErrorQueue: async () => ({ items: [] }) }, path: '/review/errors/play' });
    expect(await screen.findByText('Nada que repasar hoy')).toBeInTheDocument();
  });
});
