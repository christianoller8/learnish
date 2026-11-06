import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { celebrationBus } from '../../lib/celebrations/bus.js';
import { renderWithApp } from '../practice/testUtils.jsx';
import { holdForExam } from './examHold.js';
import { CambridgeScale } from './CambridgeScale.jsx';
import ExamReportPage from './ExamReportPage.jsx';

afterEach(() => vi.restoreAllMocks());

const comp = (id, label, raw, max, scale) => ({ id, label, raw, max, scale });
const full = [comp('reading', 'Reading', 28, 42, 171), comp('use-of-english', 'Use of English', 20, 28, 158), comp('writing', 'Writing', 28, 40, 168), comp('listening', 'Listening', 21, 30, 166), comp('speaking', 'Speaking', 42, 60, 164)];

const report = (extra = {}) => ({
  session: {
    id: 3,
    examId: 'mock-1',
    status: 'completed',
    startedAt: new Date('2026-11-01T09:00:00').getTime(),
    finishedAt: new Date('2026-11-01T12:30:00').getTime(),
    papers: [
      { paper: 'writing', result: { status: 'scored' } },
      { paper: 'speaking', result: { status: 'scored' } },
    ],
  },
  components: full,
  overall: { scale: 165, grade: 'C', cefr: 'B2', partialScale: 165, partial: false },
  parts: [{ paper: 'rue', part: 2, type: 'rue.p2', score: 5, max: 8 }],
  wrong: [{ questionId: 'mock1-rue-p2.3', taskId: 'mock1-rue-p2', n: 3, response: { text: 'what' }, correctAnswer: { text: 'how' }, explanationEs: 'Se usa *how to*.' }],
  ...extra,
});

const makeApi = (data, overrides = {}) => ({
  getExamReport: vi.fn(async () => data),
  getExam: vi.fn(async () => ({ exam: { id: 'mock-1', title: 'Simulacro completo 1' } })),
  getAlbum: vi.fn(async () => ({ pages: [{ id: 'exam', stickers: [{ number: 19, taskId: 'mock-1', title: 'Simulacro completo 1', obtainedAt: null }] }] })),
  listWritingSubmissions: vi.fn(async () => ({ items: [{ id: 8, examSessionId: 3, status: 'submitted', genre: 'essay', selfTotal: null }] })),
  createSpeakingAssessment: vi.fn(async () => ({ assessment: { rawTotal: 40, isFirst: true }, rewards: { xpGained: 0 } })),
  ...overrides,
});

describe('CambridgeScale', () => {
  it('shows the estimated global score with its grade and the five components', () => {
    render(<CambridgeScale overall={{ scale: 165, partialScale: 165, partial: false, grade: 'C', cefr: 'B2' }} components={full} />);
    expect(screen.getByText('165')).toBeInTheDocument();
    expect(screen.getByText('Estimación')).toBeInTheDocument();
    expect(screen.getByText('Grado C (B2)')).toBeInTheDocument();
    expect(screen.getByText('Speaking')).toBeInTheDocument();
  });
  it('marks a partial score as such and says what is missing', () => {
    render(<CambridgeScale overall={{ scale: null, partialScale: 158, partial: true, grade: null, cefr: null }} components={full.slice(0, 2).concat(comp('writing', 'Writing', 0, 0, null))} />);
    expect(screen.getAllByText('158').length).toBeGreaterThan(0);
    expect(screen.getByText('Estimación · parcial')).toBeInTheDocument();
    expect(screen.getByText(/Faltan notas por autoevaluar/)).toBeInTheDocument();
  });
  it('reads "< 122 (no se informa)" under the reported range', () => {
    render(<CambridgeScale overall={{ scale: 110, partialScale: 110, partial: false, grade: null, cefr: null }} components={[]} />);
    expect(screen.getByText('< 122')).toBeInTheDocument();
    expect(screen.getByText('(no se informa)')).toBeInTheDocument();
  });
});

describe('ExamReportPage', () => {
  it('releases the held celebrations and shows scale, components, parts and the wrong answers', async () => {
    const release = vi.spyOn(celebrationBus, 'releaseCelebrations');
    holdForExam(3);
    renderWithApp(<ExamReportPage />, { api: makeApi(report()), path: '/exams/session/3/report' });
    expect(await screen.findByRole('heading', { name: 'Informe del simulacro' })).toBeInTheDocument();
    expect(release).toHaveBeenCalled();
    expect(screen.getAllByRole('table')).toHaveLength(2);
    expect(screen.getByText('28 de 42')).toBeInTheDocument();
    expect(screen.getByText(/3 h 30 min en total/)).toBeInTheDocument();
    expect(screen.getByText('1 fallo')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Repasar fallos \(1\)/ })).toHaveAttribute('href', '#/review/errors/play?return=%2Fexams');
    await userEvent.click(screen.getByText(/mock1-rue-p2 · 3/));
    expect(screen.getByText('how to')).toBeInTheDocument();
  });

  it('quotes the evidence under a wrong Reading answer', async () => {
    const withEvidence = report({ wrong: [{ questionId: 'mock1-rue-p5.2', attemptId: 11, taskId: 'mock1-rue-p5', n: 2, response: { choice: 0 }, correctAnswer: { choice: 2 }, explanationEs: 'Mira el párrafo 2.', evidence: 'she never looked back' }] });
    renderWithApp(<ExamReportPage />, { api: makeApi(withEvidence), path: '/exams/session/3/report' });
    await userEvent.click(await screen.findByText(/mock1-rue-p5 · 2/));
    expect(screen.getByText('she never looked back')).toBeInTheDocument();
    expect(screen.getByText(/En el texto:/)).toBeInTheDocument();
  });

  it('releases the hold when the report fails to load and when the page closes', async () => {
    const { ApiError } = await import('../../lib/api/errors.js');
    holdForExam(3);
    const api = makeApi(null, {
      getExamReport: vi.fn(async () => {
        throw new ApiError(400, 'BAD_REQUEST', 'Boom');
      }),
    });
    const { unmount } = renderWithApp(<ExamReportPage />, { api, path: '/exams/session/3/report' });
    expect(await screen.findByText('No he podido cargar el informe')).toBeInTheDocument();
    expect(celebrationBus.isHeld()).toBe(true);
    unmount();
    expect(celebrationBus.isHeld()).toBe(false);
  });

  it('reminds you to self-assess Writing and Speaking and takes the Speaking scores', async () => {
    const pending = report({
      session: { ...report().session, papers: [{ paper: 'writing', result: { status: 'awaiting_self_assessment' } }, { paper: 'speaking', result: { status: 'awaiting_self_assessment' } }] },
      overall: { scale: null, grade: null, cefr: null, partialScale: 160, partial: true },
      components: full.slice(0, 2).concat(full[3]),
    });
    const api = makeApi(pending);
    renderWithApp(<ExamReportPage />, { api, path: '/exams/session/3/report' });
    expect(await screen.findByText('Te falta autoevaluar')).toBeInTheDocument();
    const link = await screen.findByRole('link', { name: /Part 1 · Essay/ });
    expect(link).toHaveAttribute('href', '#/writing/submission/8');
    expect(screen.getByText('Estimación · parcial')).toBeInTheDocument();
    const user = userEvent.setup();
    for (const name of ['Grammar and Vocabulary', 'Discourse Management', 'Pronunciation', 'Interactive Communication', 'Global Achievement']) {
      await user.click(within(screen.getByRole('radiogroup', { name: `Puntuación de ${name}` })).getByRole('radio', { name: '4' }));
    }
    await user.click(screen.getByRole('button', { name: 'Guardar autoevaluación' }));
    expect(api.createSpeakingAssessment).toHaveBeenCalledWith({
      examSessionId: 3,
      scores: { grammarVocabulary: 4, discourseManagement: 4, pronunciation: 4, interactiveCommunication: 4, globalAchievement: 4 },
    });
  });

  it('explains a missing report', async () => {
    const { ApiError } = await import('../../lib/api/errors.js');
    const api = makeApi(report(), {
      getExamReport: vi.fn(async () => {
        throw new ApiError(404, 'NOT_FOUND', 'No existe');
      }),
    });
    renderWithApp(<ExamReportPage />, { api, path: '/exams/session/9/report' });
    expect(await screen.findByText('No encuentro este informe')).toBeInTheDocument();
  });
});
