import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { buildQuestions } from '../answerState.js';
import { TaskBody } from './TaskBody.jsx';

function ctxFor(task, overrides = {}) {
  return {
    task,
    questions: buildQuestions(task),
    answers: {},
    results: {},
    xp: {},
    current: 0,
    setCurrent: vi.fn(),
    setAnswer: vi.fn(),
    requestCheck: vi.fn(),
    readOnly: false,
    showFeedback: true,
    component: 'reading',
    mode: 'practice',
    ...overrides,
  };
}

describe('Part 4 (key word transformation)', () => {
  const task = {
    type: 'rue.p4',
    instructions: 'Complete the second sentence.',
    questions: [{ id: 'k.1', n: 1, sentence: 'It is not necessary to go.', keyword: 'NEED', before: 'You', after: 'go.' }],
  };
  it('counts words live and asks for the key word', async () => {
    const ctx = ctxFor(task, { answers: { 'k.1': { text: 'have to' } } });
    render(<TaskBody ctx={ctx} />);
    expect(screen.getByRole('status')).toHaveTextContent('falta NEED');
  });
  it('reports a valid answer', () => {
    render(<TaskBody ctx={ctxFor(task, { answers: { 'k.1': { text: "don't need to" } } })} />);
    expect(screen.getByRole('status')).toHaveTextContent('4 palabras, incluye NEED');
  });
  it('sends typed text through setAnswer', async () => {
    const ctx = ctxFor(task);
    render(<TaskBody ctx={ctx} />);
    await userEvent.type(screen.getByLabelText('Tu respuesta a la pregunta 1'), 'a');
    expect(ctx.setAnswer).toHaveBeenCalledWith('k.1', { text: 'a' });
  });
});

describe('Part 6 (gapped text)', () => {
  const task = {
    type: 'rue.p6',
    instructions: 'Choose the sentence.',
    title: 'Lighthouse',
    text: ['It stood alone. {{1}} Years later it was lit. {{2}}'],
    sentences: ['It was built in 1850.', 'Nobody knew why.', 'A storm changed that.'],
    questions: [
      { id: 'g.1', n: 1 },
      { id: 'g.2', n: 2 },
    ],
  };
  it('places the chosen sentence in the current gap', async () => {
    const ctx = ctxFor(task);
    render(<TaskBody ctx={ctx} />);
    const group = screen.getByRole('radiogroup', { name: 'Frase para el hueco 1' });
    await userEvent.click(within(group).getByRole('radio', { name: /Nobody knew why/ }));
    expect(ctx.setAnswer).toHaveBeenCalledWith('g.1', { choice: 1 });
  });
  it('dims a sentence already used in another gap and shows it in the text', () => {
    const ctx = ctxFor(task, { answers: { 'g.2': { choice: 2 } } });
    render(<TaskBody ctx={ctx} />);
    expect(screen.getByRole('button', { name: 'Hueco 2: frase C' })).toBeInTheDocument();
    const used = screen.getByRole('radio', { name: /A storm changed that/ });
    expect(used).toHaveAttribute('aria-disabled', 'true');
    expect(within(used).getByText('Hueco 2')).toBeInTheDocument();
  });
});

describe('Part 7 (multiple matching)', () => {
  const task = {
    type: 'rue.p7',
    instructions: 'Match the statements.',
    title: 'Hobbies',
    sections: [
      { label: 'A', title: 'Chess', text: ['About chess.'] },
      { label: 'B', title: 'Climbing', text: ['About climbing.'] },
    ],
    questions: [{ id: 'm.1', n: 1, prompt: 'Who enjoys heights?' }],
  };
  it('offers one letter per section and reports the choice', async () => {
    const ctx = ctxFor(task);
    render(<TaskBody ctx={ctx} />);
    const group = screen.getByRole('radiogroup', { name: 'Sección de la pregunta 1' });
    expect(within(group).getAllByRole('radio')).toHaveLength(2);
    await userEvent.click(within(group).getByRole('radio', { name: 'B' }));
    expect(ctx.setAnswer).toHaveBeenCalledWith('m.1', { choice: 1 });
  });
  it('tells where the right section was after a miss', () => {
    const results = { 'm.1': { questionId: 'm.1', attemptId: 1, score: 0, maxScore: 1, correct: false, partial: false, isFirstAttempt: true, correctAnswer: { choice: 1 }, acceptedAnswers: [], explanationEs: 'x', canAccept: false } };
    render(<TaskBody ctx={ctxFor(task, { answers: { 'm.1': { choice: 0 } }, results })} />);
    expect(screen.getAllByText(/Está en la sección B/).length).toBeGreaterThan(0);
  });
});
