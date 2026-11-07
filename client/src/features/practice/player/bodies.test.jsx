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

describe('Part 5 evidence', () => {
  const task = {
    type: 'rue.p5',
    instructions: 'Choose the best answer.',
    title: 'The night shift',
    text: ['Maya started the night shift in March.', 'She loved the quiet corridors, which made her feel calm.'],
    questions: [
      { id: 'r.1', n: 1, stem: 'When did Maya start?', options: ['In March', 'In May', 'In June', 'In July'] },
      { id: 'r.2', n: 2, stem: 'How did she feel?', options: ['Calm', 'Tired', 'Afraid', 'Bored'] },
    ],
  };
  const graded = (id, evidence) => ({ questionId: id, attemptId: 1, score: 1, maxScore: 1, correct: true, partial: false, isFirstAttempt: true, correctAnswer: { choice: 0 }, acceptedAnswers: [], explanationEs: 'x', canAccept: false, evidence });

  it('draws no underline before an answer is graded', () => {
    const { container } = render(<TaskBody ctx={ctxFor(task)} />);
    expect(container.querySelector('mark')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ver en el texto' })).not.toBeInTheDocument();
  });

  it('underlines the evidence of graded questions and highlights the current one', () => {
    const results = { 'r.1': graded('r.1', 'started the night shift in March'), 'r.2': graded('r.2', 'made her feel calm') };
    const { container } = render(<TaskBody ctx={ctxFor(task, { results, current: 1 })} />);
    const marks = [...container.querySelectorAll('mark')];
    expect(marks.map((m) => m.textContent)).toEqual(['started the night shift in March', 'made her feel calm']);
    expect(marks.map((m) => m.hasAttribute('data-evidence-current'))).toEqual([false, true]);
    expect(screen.getAllByRole('button', { name: 'Ver en el texto' })).toHaveLength(2);
  });

  it('moves the current question to the one whose button is pressed', async () => {
    const results = { 'r.1': graded('r.1', 'started the night shift in March') };
    const ctx = ctxFor(task, { results });
    render(<TaskBody ctx={ctx} />);
    await userEvent.click(screen.getByRole('button', { name: 'Ver en el texto' }));
    expect(ctx.setCurrent).toHaveBeenCalledWith(0);
  });

  it('scrolls only the text column to the evidence, never the page', () => {
    const results = { 'r.1': graded('r.1', 'started the night shift in March') };
    const scrollTo = vi.fn();
    const intoView = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
    const realStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((node) => (node.dataset?.column ? { overflowY: 'auto' } : realStyle(node)));
    Element.prototype.scrollTo = scrollTo;
    try {
      const { container } = render(
        <div data-column="1">
          <TaskBody ctx={ctxFor(task, { results, current: 0 })} />
        </div>,
      );
      expect(container.querySelector('mark')).not.toBeNull();
      expect(scrollTo).toHaveBeenCalled();
      expect(intoView).not.toHaveBeenCalled();
    } finally {
      // A failing assertion must not leak the patched prototype or the spies into the next test.
      delete Element.prototype.scrollTo;
      vi.restoreAllMocks();
    }
  });

  it('moves the page the minimum when there is no scrolling column (narrow layout)', () => {
    const results = { 'r.1': graded('r.1', 'started the night shift in March') };
    const intoView = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
    render(<TaskBody ctx={ctxFor(task, { results, current: 0 })} />);
    expect(intoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'nearest' }));
    vi.restoreAllMocks();
  });

  it('does not break when the quote is not in the text', () => {
    const { container } = render(<TaskBody ctx={ctxFor(task, { results: { 'r.1': graded('r.1', 'a sentence that is nowhere') } })} />);
    expect(container.querySelector('mark')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ver en el texto' })).not.toBeInTheDocument();
  });
});
