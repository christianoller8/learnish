import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildQuestions } from '../answerState.js';
import { TaskBody } from './TaskBody.jsx';

const realMatchMedia = window.matchMedia;

/** Fakes `matchMedia` for a viewport width: every `(max-width: Npx)` query matches when the width is at most N. */
function viewport(width) {
  window.matchMedia = (query) => {
    const max = /max-width:\s*(\d+)px/.exec(query);
    return { matches: max ? width <= Number(max[1]) : false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} };
  };
}
afterEach(() => {
  window.matchMedia = realMatchMedia;
});

const graded = (id, extra = {}) => ({ questionId: id, attemptId: 1, score: 1, maxScore: 1, correct: true, partial: false, isFirstAttempt: true, correctAnswer: { choice: 0 }, acceptedAnswers: [], explanationEs: 'Porque sí.', canAccept: false, ...extra });

/** Keeps `current`, `answers` and `results` like the player does, so the body behaves as in the app. */
function Harness({ task, initial = {}, showFeedback = true }) {
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState(initial.answers ?? {});
  const [results, setResults] = useState(initial.results ?? {});
  const ctx = {
    task,
    questions: buildQuestions(task),
    answers,
    results,
    xp: {},
    current,
    setCurrent,
    setAnswer: (id, response) => {
      setAnswers((prev) => ({ ...prev, [id]: response }));
      if (showFeedback) setResults((prev) => ({ ...prev, [id]: graded(id, { correct: response.choice === 0, score: response.choice === 0 ? 1 : 0, correctAnswer: { choice: 0 } }) }));
    },
    requestCheck: vi.fn(),
    readOnly: false,
    showFeedback,
    component: 'use-of-english',
    mode: showFeedback ? 'practice' : 'exam',
  };
  return <TaskBody ctx={ctx} />;
}

const part1 = {
  type: 'rue.p1',
  instructions: 'Choose the best word.',
  title: 'A new city',
  text: ['She {{1}} to the city last year and {{2}} a flat.'],
  questions: [
    { id: 'c.1', n: 1, options: ['moved', 'went', 'came', 'ran'] },
    { id: 'c.2', n: 2, options: ['rented', 'hired', 'lent', 'paid'] },
  ],
};

describe('Part 1 on a phone (R13)', () => {
  it('draws no side panel: tapping a gap opens the sheet with its sentence and options', async () => {
    viewport(375);
    render(<Harness task={part1} />);
    expect(screen.queryByRole('complementary', { name: 'Hueco actual' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Hueco 2/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Hueco 2 de 2' });
    expect(within(sheet).getByRole('radiogroup', { name: 'Opciones del hueco 2' })).toBeInTheDocument();
    expect(within(sheet).getAllByRole('radio')).toHaveLength(4);
  });

  it('grades from the sheet, shows the feedback there and moves on with "Siguiente hueco"', async () => {
    viewport(375);
    render(<Harness task={part1} />);
    await userEvent.click(screen.getByRole('button', { name: /^Hueco 1/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Hueco 1 de 2' });
    expect(within(sheet).queryByRole('button', { name: 'Siguiente hueco' })).not.toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('radio', { name: /A\. moved/ }));
    expect(await within(sheet).findByText('Correcto.')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Siguiente hueco' }));
    expect(await screen.findByRole('dialog', { name: 'Hueco 2 de 2' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Opciones del hueco 2' })).toBeInTheDocument();
  });

  it('closes after the last gap and gives the focus back to the gap', async () => {
    viewport(375);
    render(<Harness task={part1} initial={{ answers: { 'c.1': { choice: 0 } }, results: { 'c.1': graded('c.1') } }} />);
    await userEvent.click(screen.getByRole('button', { name: /^Hueco 2/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Hueco 2 de 2' });
    await userEvent.click(within(sheet).getByRole('radio', { name: /A\. rented/ }));
    await userEvent.click(await within(sheet).findByRole('button', { name: 'Cerrar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Hueco 2/ })));
  });

  it('keeps the old stacked panel on a tablet and on desktop', () => {
    viewport(900);
    render(<Harness task={part1} />);
    expect(screen.getByRole('complementary', { name: 'Hueco actual' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('works the same in a mock exam, without grading', async () => {
    viewport(375);
    render(<Harness task={part1} showFeedback={false} />);
    await userEvent.click(screen.getByRole('button', { name: /^Hueco 1/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Hueco 1 de 2' });
    await userEvent.click(within(sheet).getByRole('radio', { name: /B\. went/ }));
    expect(within(sheet).queryByText('Correcto.')).not.toBeInTheDocument();
    expect(within(sheet).queryByText('No es esa.')).not.toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Siguiente hueco' })).toBeInTheDocument();
  });
});

describe('Parts 2 and 3 on a phone', () => {
  const part2 = {
    type: 'rue.p2',
    instructions: 'Write one word.',
    title: 'Open cloze',
    text: ['It was the {{1}} day of the year.'],
    questions: [{ id: 'o.1', n: 1 }],
  };

  it('keeps the field inline and opens the sheet from a graded gap', async () => {
    viewport(375);
    const result = graded('o.1', { correct: false, score: 0, correctAnswer: { text: 'longest' }, explanationEs: 'Superlativo.' });
    render(<Harness task={part2} initial={{ answers: { 'o.1': { text: 'long' } }, results: { 'o.1': result } }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Hueco 1: ver la explicación' }));
    const sheet = await screen.findByRole('dialog', { name: 'Hueco 1 de 1' });
    expect(within(sheet).getByText('Superlativo.')).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Cerrar' })).toBeInTheDocument();
  });

  it('shows an ungraded field as a normal input', () => {
    viewport(375);
    render(<Harness task={part2} />);
    expect(screen.getByRole('textbox', { name: 'Hueco 1' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Part 6 on a phone', () => {
  const part6 = {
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

  it('opens the bank of sentences in the sheet when a gap is tapped', async () => {
    viewport(375);
    render(<Harness task={part6} />);
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Vista' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Hueco 2, vacío' }));
    const sheet = await screen.findByRole('dialog', { name: 'Hueco 2 de 2' });
    expect(within(sheet).getByRole('radiogroup', { name: 'Frase para el hueco 2' })).toBeInTheDocument();
    expect(within(sheet).getAllByRole('radio')).toHaveLength(3);
  });

  it('keeps the Text and Sentences tabs between 768 and 1023 px', () => {
    viewport(900);
    render(<Harness task={part6} />);
    expect(screen.getByRole('radiogroup', { name: 'Vista' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
