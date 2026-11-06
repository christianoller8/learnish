import { describe, expect, it } from 'vitest';
import { buildDailyPlan, focusComponent, phaseFor, typeWeakness } from '../../src/domain/plan.js';

const TODAY = '2026-11-05';
const TYPES = ['rue.p1', 'rue.p2', 'rue.p3', 'rue.p4', 'rue.p5', 'rue.p6', 'rue.p7', 'listening.p1', 'listening.p2', 'listening.p3', 'listening.p4'];

function inputs(patch = {}) {
  return {
    today: TODAY,
    examDate: null,
    dailyGoalXp: 50,
    errorsDue: 0,
    vocabDue: 0,
    vocabNewAvailable: 0,
    typeStats: TYPES.map((type) => ({ type, score: 5, maxScore: 10, count: 10, unseenTasks: 1, totalTasks: 3, lastDay: '2026-11-01' })),
    componentEstimates: {
      reading: { scale: 160, count: 20 },
      'use-of-english': { scale: 160, count: 20 },
      writing: { scale: 160, count: 1 },
      listening: { scale: 160, count: 20 },
      speaking: { scale: 160, count: 1 },
    },
    writing: { lastSubmittedDay: TODAY, genreCounts: { essay: 0, article: 0, email: 0, letter: 0, report: 0, review: 0 } },
    speaking: { lastAssessmentDay: TODAY, partCounts: { 1: 0, 2: 0, 3: 0, 4: 0 } },
    theory: { weakTopicId: null, hasMiniTest: false, miniTestPassed: false },
    mocks: { completedCount: 0, lastCompletedDay: null, available: false, nextExamId: null },
    nextTasks: Object.fromEntries(TYPES.map((t) => [t, { taskId: `${t.replace('.', '-')}-001`, questionCount: 8 }])),
    nextWritingTasks: { essay: 'writing-p1-001', article: 'writing-p2-001', email: 'writing-p2-005', letter: 'writing-p2-007', report: 'writing-p2-009', review: 'writing-p2-012' },
    nextSpeakingTasks: { 1: 'speaking-p1-001', 2: 'speaking-p2-001', 3: 'speaking-p3-001', 4: 'speaking-p4-001' },
    guideId: 'guide-reading-use-of-english',
    ...patch,
  };
}

const kinds = (plan) => plan.items.map((i) => i.kind);

describe('phaseFor', () => {
  it('follows the days to the exam', () => {
    expect(phaseFor(null)).toBe('no-date');
    expect(phaseFor(-1)).toBe('no-date');
    expect(phaseFor(0)).toBe('exam-day');
    expect(phaseFor(1)).toBe('final');
    expect(phaseFor(14)).toBe('final');
    expect(phaseFor(15)).toBe('consolidation');
    expect(phaseFor(60)).toBe('consolidation');
    expect(phaseFor(61)).toBe('foundation');
  });
});

describe('focusComponent', () => {
  it('is the component with the lowest estimated scale', () => {
    expect(focusComponent(inputs({ componentEstimates: { reading: { scale: 170 }, 'use-of-english': { scale: 150 }, writing: { scale: null }, listening: { scale: 165 }, speaking: { scale: 155 } } }).componentEstimates)).toBe('use-of-english');
  });

  it('treats components without data as 150 so they get covered', () => {
    expect(focusComponent({ reading: { scale: 170 }, 'use-of-english': { scale: 160 }, writing: { scale: null }, listening: { scale: 165 }, speaking: { scale: 155 } })).toBe('writing');
    expect(focusComponent({ reading: { scale: 140 }, 'use-of-english': { scale: 160 }, writing: { scale: null }, listening: { scale: 165 }, speaking: { scale: 155 } })).toBe('reading');
  });

  it('breaks ties in component order', () => {
    expect(focusComponent({})).toBe('reading');
  });
});

describe('typeWeakness', () => {
  const stat = { type: 'rue.p2', score: 4, maxScore: 8, count: 8, unseenTasks: 1, totalTasks: 2, lastDay: '2026-10-29' };

  it('combines inaccuracy, unseen tasks and staleness', () => {
    const w = typeWeakness(stat, TODAY, false);
    const acc = (4 + 1) / (8 + 2);
    expect(w).toBeCloseTo(0.6 * (1 - acc) + 0.25 * 0.5 + 0.15 * (7 / 14), 10);
  });

  it('is 25 percent higher for the focus component', () => {
    expect(typeWeakness(stat, TODAY, true)).toBeCloseTo(typeWeakness(stat, TODAY, false) * 1.25, 10);
  });

  it('treats a never practised type as fully stale and caps staleness at 1', () => {
    const fresh = { type: 'rue.p1', score: 0, maxScore: 0, count: 0, unseenTasks: 3, totalTasks: 3, lastDay: null };
    expect(typeWeakness(fresh, TODAY, false)).toBeCloseTo(0.6 * 0.5 + 0.25 + 0.15, 10);
    expect(typeWeakness({ ...stat, lastDay: '2026-01-01' }, TODAY, false)).toBeCloseTo(0.6 * 0.5 + 0.25 * 0.5 + 0.15, 10);
  });

  it('handles a type without tasks', () => {
    expect(typeWeakness({ ...stat, totalTasks: 0, unseenTasks: 0 }, TODAY, false)).toBeGreaterThan(0);
  });
});

describe('buildDailyPlan: exam day', () => {
  it('only suggests a guide and rest', () => {
    const plan = buildDailyPlan(inputs({ examDate: TODAY, errorsDue: 12, vocabDue: 20 }));
    expect(plan).toMatchObject({ date: TODAY, phase: 'exam-day', daysToExam: 0 });
    expect(kinds(plan)).toEqual(['guide-review', 'rest']);
    expect(plan.items[0]).toMatchObject({ id: 'guide-review:guide-reading-use-of-english', route: '/theory/guide-reading-use-of-english', estMinutes: 10, xpEstimate: 0, target: 1 });
    expect(plan.items[1].xpEstimate).toBe(0);
  });
});

describe('buildDailyPlan: review items', () => {
  it('adds error and vocabulary items with the targets of the table', () => {
    const plan = buildDailyPlan(inputs({ errorsDue: 30, vocabDue: 40, vocabNewAvailable: 10 }));
    expect(plan.items[0]).toMatchObject({ id: 'srs-errors:today', kind: 'srs-errors', route: '/review/errors/play', target: 20, estMinutes: 15, xpEstimate: 80 });
    expect(plan.items[1]).toMatchObject({ id: 'srs-vocab:today', kind: 'srs-vocab', route: '/flashcards', target: 35, xpEstimate: 70 });
    expect(plan.items[1].estMinutes).toBeCloseTo(10.5);
  });

  it('allows 10 new cards in foundation and 5 otherwise', () => {
    expect(buildDailyPlan(inputs({ examDate: '2027-03-01', vocabNewAvailable: 10 })).items[0].target).toBe(10);
    expect(buildDailyPlan(inputs({ examDate: '2026-12-01', vocabNewAvailable: 10 })).items[0].target).toBe(5);
    expect(buildDailyPlan(inputs({ vocabNewAvailable: 10 })).items[0].target).toBe(5);
  });

  it('has no review items when nothing is due', () => {
    expect(kinds(buildDailyPlan(inputs()))).not.toContain('srs-errors');
    expect(kinds(buildDailyPlan(inputs()))).not.toContain('srs-vocab');
  });
});

describe('buildDailyPlan: practice', () => {
  it('picks the two weakest types of different components', () => {
    const stats = inputs().typeStats.map((s) => {
      if (s.type === 'rue.p2') return { ...s, score: 1 };
      if (s.type === 'rue.p3') return { ...s, score: 2 };
      if (s.type === 'listening.p2') return { ...s, score: 3 };
      return { ...s, score: 9 };
    });
    const plan = buildDailyPlan(inputs({ typeStats: stats }));
    const practice = plan.items.filter((i) => i.kind === 'practice-task');
    expect(practice.map((i) => i.id)).toEqual(['practice-task:rue-p2-001', 'practice-task:listening-p2-001']);
    expect(practice[0]).toMatchObject({ route: '/practice/task/rue-p2-001', target: 1, xpEstimate: 56 });
  });

  it('boosts the types of the focus component', () => {
    const plan = buildDailyPlan(inputs({
      componentEstimates: { reading: { scale: 170 }, 'use-of-english': { scale: 170 }, writing: { scale: 170 }, listening: { scale: 120 }, speaking: { scale: 170 } },
    }));
    expect(plan.focusComponent).toBe('listening');
    expect(plan.items.find((i) => i.kind === 'practice-task').id).toMatch(/listening/);
  });

  it('uses a single practice item in the final phase', () => {
    const plan = buildDailyPlan(inputs({ examDate: '2026-11-12' }));
    expect(plan.phase).toBe('final');
    expect(plan.items.filter((i) => i.kind === 'practice-task').length).toBeGreaterThanOrEqual(1);
    expect(plan.items.filter((i) => i.kind === 'practice-task' && i.estMinutes).length).toBeLessThanOrEqual(2);
  });

  it('ignores types without a next task', () => {
    const nextTasks = { ...inputs().nextTasks, 'rue.p2': null };
    const stats = inputs().typeStats.map((s) => (s.type === 'rue.p2' ? { ...s, score: 0 } : s));
    const plan = buildDailyPlan(inputs({ nextTasks, typeStats: stats }));
    expect(plan.items.some((i) => i.id.includes('rue-p2'))).toBe(false);
  });

  it('adds more practice until the daily goal is covered', () => {
    const plan = buildDailyPlan(inputs({ dailyGoalXp: 200 }));
    expect(plan.items.filter((i) => i.kind === 'practice-task').length).toBeGreaterThan(2);
    expect(plan.items.length).toBeLessThanOrEqual(6);
  });

  it('never exceeds six items', () => {
    const plan = buildDailyPlan(inputs({
      dailyGoalXp: 200, errorsDue: 5, vocabDue: 5,
      writing: { lastSubmittedDay: '2026-10-01', genreCounts: {} },
      theory: { weakTopicId: 'grammar-conditionals', hasMiniTest: true, miniTestPassed: false },
    }));
    expect(plan.items.length).toBeLessThanOrEqual(6);
  });
});

describe('buildDailyPlan: writing and speaking', () => {
  const stale = { lastSubmittedDay: '2026-11-01', genreCounts: { essay: 2, article: 0, email: 1, letter: 1, report: 1, review: 1 } };

  it('asks for Writing after three days without a submission', () => {
    const plan = buildDailyPlan(inputs({ writing: stale }));
    expect(plan.items.find((i) => i.kind === 'writing-submit')).toMatchObject({ id: 'writing-submit:writing-p2-001', route: '/writing/task/writing-p2-001', estMinutes: 40, xpEstimate: 60, target: 1 });
  });

  it('does not ask for Writing after two days', () => {
    expect(kinds(buildDailyPlan(inputs({ writing: { ...stale, lastSubmittedDay: '2026-11-03' } })))).not.toContain('writing-submit');
  });

  it('starts with the essay when genres tie', () => {
    const tie = { lastSubmittedDay: null, genreCounts: { essay: 0, article: 0, email: 0, letter: 0, report: 0, review: 0 } };
    expect(buildDailyPlan(inputs({ writing: tie })).items.find((i) => i.kind === 'writing-submit').id).toBe('writing-submit:writing-p1-001');
  });

  it('asks for Speaking after four days with the least practised part', () => {
    const speaking = { lastAssessmentDay: '2026-11-01', partCounts: { 1: 3, 2: 0, 3: 1, 4: 1 } };
    expect(buildDailyPlan(inputs({ speaking })).items.find((i) => i.kind === 'speaking-session')).toMatchObject({ id: 'speaking-session:speaking-p2-001', route: '/speaking/task/speaking-p2-001', estMinutes: 15, xpEstimate: 25 });
    expect(kinds(buildDailyPlan(inputs({ speaking: { ...speaking, lastAssessmentDay: '2026-11-02' } })))).not.toContain('speaking-session');
  });

  it('keeps one production item: the focus component wins', () => {
    const writing = { lastSubmittedDay: null, genreCounts: {} };
    const speaking = { lastAssessmentDay: null, partCounts: {} };
    const focusSpeaking = { reading: { scale: 170 }, 'use-of-english': { scale: 170 }, writing: { scale: 170 }, listening: { scale: 170 }, speaking: { scale: 120 } };
    const plan = buildDailyPlan(inputs({ writing, speaking, componentEstimates: focusSpeaking }));
    expect(kinds(plan)).toContain('speaking-session');
    expect(kinds(plan)).not.toContain('writing-submit');
  });

  it('uses the parity of the day when neither is the focus', () => {
    const writing = { lastSubmittedDay: null, genreCounts: {} };
    const speaking = { lastAssessmentDay: null, partCounts: {} };
    const focusReading = { reading: { scale: 100 }, 'use-of-english': { scale: 170 }, writing: { scale: 170 }, listening: { scale: 170 }, speaking: { scale: 170 } };
    const even = buildDailyPlan(inputs({ today: '2026-11-04', writing, speaking, componentEstimates: focusReading }));
    const odd = buildDailyPlan(inputs({ today: '2026-11-05', writing, speaking, componentEstimates: focusReading }));
    expect([kinds(even).includes('writing-submit'), kinds(odd).includes('writing-submit')].sort()).toEqual([false, true]);
  });
});

describe('buildDailyPlan: theory and mock', () => {
  it('suggests the theory of the weakest topic when its mini-test is not passed', () => {
    const plan = buildDailyPlan(inputs({ theory: { weakTopicId: 'grammar-conditionals', hasMiniTest: true, miniTestPassed: false } }));
    expect(plan.items.find((i) => i.kind === 'theory-topic')).toMatchObject({ id: 'theory-topic:grammar-conditionals', route: '/theory/grammar-conditionals', estMinutes: 15, xpEstimate: 20 });
  });

  it('skips theory when the mini-test is passed or there is no weak topic', () => {
    expect(kinds(buildDailyPlan(inputs({ theory: { weakTopicId: 'grammar-conditionals', hasMiniTest: true, miniTestPassed: true } })))).not.toContain('theory-topic');
    expect(kinds(buildDailyPlan(inputs()))).not.toContain('theory-topic');
  });

  const mockInputs = (examDate, lastCompletedDay) => inputs({
    examDate,
    writing: { lastSubmittedDay: null, genreCounts: {} },
    mocks: { completedCount: 1, lastCompletedDay, available: true, nextExamId: 'mock-1' },
  });

  it('adds a mock in consolidation after 14 days and drops production and extra practice', () => {
    const plan = buildDailyPlan(mockInputs('2027-01-01', '2026-10-20'));
    expect(plan.phase).toBe('consolidation');
    expect(plan.items.find((i) => i.kind === 'mock-exam')).toMatchObject({ id: 'mock-exam:mock-1', route: '/exams', estMinutes: 210, xpEstimate: 600, target: 1 });
    expect(kinds(plan)).not.toContain('writing-submit');
    expect(plan.items.filter((i) => i.kind === 'practice-task')).toHaveLength(1);
  });

  it('waits when the last mock is recent', () => {
    expect(kinds(buildDailyPlan(mockInputs('2027-01-01', '2026-10-25')))).not.toContain('mock-exam');
  });

  it('asks for a mock every 7 days in the final phase', () => {
    expect(kinds(buildDailyPlan(mockInputs('2026-11-15', '2026-10-29')))).toContain('mock-exam');
    expect(kinds(buildDailyPlan(mockInputs('2026-11-15', '2026-11-01')))).not.toContain('mock-exam');
  });

  it('asks for the first mock when none was done', () => {
    expect(kinds(buildDailyPlan(mockInputs('2026-12-01', null)))).toContain('mock-exam');
  });

  it('never in foundation or without an available mock', () => {
    expect(kinds(buildDailyPlan(mockInputs('2027-06-01', null)))).not.toContain('mock-exam');
    const none = inputs({ examDate: '2026-12-01', mocks: { completedCount: 0, lastCompletedDay: null, available: false, nextExamId: null } });
    expect(kinds(buildDailyPlan(none))).not.toContain('mock-exam');
  });
});
