import { describe, expect, it } from 'vitest';
import {
  answerBatches,
  buildExamAudioPlan,
  describeSubmit,
  examTasksOf,
  flattenQuestions,
  gradeLabel,
  paperLabel,
  paperOrder,
  scaleBandPosition,
  secondsLeftText,
  unansweredCount,
  warningCrossed,
} from './logic.js';

const rueTask = (id, type, count) => ({ id, type, questions: Array.from({ length: count }, (_, i) => ({ id: `${id}.${i + 1}`, n: i + 1, ...(type === 'rue.p1' ? { options: ['a', 'b', 'c', 'd'] } : {}) })) });

describe('paper order and labels', () => {
  it('keeps the four papers in exam order', () => {
    expect(paperOrder).toEqual(['rue', 'writing', 'listening', 'speaking']);
    expect(paperLabel('rue')).toBe('Reading and Use of English');
    expect(paperLabel('speaking')).toBe('Speaking');
  });
});

describe('examTasksOf', () => {
  const exam = {
    papers: [
      { paper: 'rue', minutes: 75, tasks: ['r1', 'r2'] },
      { paper: 'writing', minutes: 80, part1: 'w1', part2Options: ['w2a', 'w2b'] },
      { paper: 'listening', minutes: 40, tasks: ['l1'] },
      { paper: 'speaking', minutes: 14, tasks: ['s1', 's2'] },
    ],
  };
  it('lists the task ids of a paper, with the chosen Part 2 for Writing', () => {
    expect(examTasksOf(exam, 'rue')).toEqual(['r1', 'r2']);
    expect(examTasksOf(exam, 'writing', 'w2b')).toEqual(['w1', 'w2b']);
    expect(examTasksOf(exam, 'writing')).toEqual(['w1']);
    expect(examTasksOf(exam, 'speaking')).toEqual(['s1', 's2']);
    expect(examTasksOf(exam, 'missing')).toEqual([]);
  });
});

describe('flattenQuestions', () => {
  it('numbers questions continuously across parts and groups them by part', () => {
    const questions = flattenQuestions([rueTask('a', 'rue.p1', 3), rueTask('b', 'rue.p2', 2)]);
    expect(questions.map((q) => q.display)).toEqual([1, 2, 3, 4, 5]);
    expect(questions.map((q) => q.taskIndex)).toEqual([0, 0, 0, 1, 1]);
    expect(questions[3]).toMatchObject({ id: 'b.1', format: 'text', taskId: 'b', indexInTask: 0 });
    expect(questions[0]).toMatchObject({ format: 'choice', optionCount: 4 });
    expect(questions.map((q) => q.groupStart)).toEqual([true, false, false, true, false]);
  });
  it('ignores tasks without question records (Writing and Speaking)', () => {
    expect(flattenQuestions([{ id: 'w', type: 'writing.p1' }, rueTask('a', 'rue.p2', 1)])).toHaveLength(1);
  });
});

describe('unansweredCount', () => {
  const questions = flattenQuestions([rueTask('a', 'rue.p2', 3)]);
  it('counts blanks and empty text as unanswered', () => {
    expect(unansweredCount(questions, { 'a.1': { text: 'to' }, 'a.2': { text: '  ' } })).toBe(2);
    expect(unansweredCount(questions, { 'a.1': { text: 'to' }, 'a.2': { text: 'x' }, 'a.3': { text: 'y' } })).toBe(0);
  });
  it('counts a choice of 0 as answered', () => {
    const qs = flattenQuestions([rueTask('c', 'rue.p1', 2)]);
    expect(unansweredCount(qs, { 'c.1': { choice: 0 } })).toBe(1);
  });
});

describe('describeSubmit', () => {
  it('says what is left before handing in the paper', () => {
    expect(describeSubmit({ unanswered: 12, remainingMs: 14 * 60_000 })).toBe('Te quedan 12 preguntas sin responder y 14 minutos.');
    expect(describeSubmit({ unanswered: 1, remainingMs: 60_000 })).toBe('Te queda 1 pregunta sin responder y 1 minuto.');
    expect(describeSubmit({ unanswered: 0, remainingMs: 90 * 1000 })).toBe('Has respondido todo. Te quedan 2 minutos.');
    expect(describeSubmit({ unanswered: 0, remainingMs: 20_000 })).toBe('Has respondido todo. Te queda menos de un minuto.');
  });
});

describe('warningCrossed', () => {
  const min = (m) => m * 60_000;
  it('fires once when the clock crosses 10, 5 and 1 minutes', () => {
    expect(warningCrossed(min(10) + 500, min(10) - 500)).toBe(10);
    expect(warningCrossed(min(5) + 100, min(5) - 100)).toBe(5);
    expect(warningCrossed(min(1) + 100, min(1) - 100)).toBe(1);
  });
  it('does not fire away from the thresholds or when the clock goes up', () => {
    expect(warningCrossed(min(20), min(19))).toBeNull();
    expect(warningCrossed(min(9), min(10))).toBeNull();
    expect(warningCrossed(min(4), min(4) - 1000)).toBeNull();
  });
  it('reports the lowest threshold when a long gap skips several', () => {
    expect(warningCrossed(min(11), min(4))).toBe(5);
  });
});

describe('secondsLeftText', () => {
  it('formats the remaining time for announcements', () => {
    expect(secondsLeftText(10 * 60_000)).toBe('10 minutos');
    expect(secondsLeftText(60_000)).toBe('1 minuto');
    expect(secondsLeftText(5 * 60_000)).toBe('5 minutos');
  });
});

describe('answerBatches', () => {
  it('sends answers in batches of at most 60', () => {
    const ids = Array.from({ length: 130 }, (_, i) => `q.${i}`);
    const answers = Object.fromEntries(ids.map((id) => [id, { choice: 0 }]));
    const batches = answerBatches(ids, answers);
    expect(batches.map((b) => b.length)).toEqual([60, 60, 10]);
    expect(batches[0][0]).toEqual({ questionId: 'q.0', response: { choice: 0 } });
  });
  it('skips ids without an answer', () => {
    expect(answerBatches(['a', 'b'], { a: { text: 'x' } })).toEqual([[{ questionId: 'a', response: { text: 'x' } }]]);
    expect(answerBatches([], {})).toEqual([]);
  });
});

describe('buildExamAudioPlan (ARCHITECTURE §8.13)', () => {
  const turn = (text) => ({ speaker: 'S', voice: 'female', text });
  const p1 = { id: 'l1', type: 'listening.p1', questions: [{ id: 'l1.1', n: 1, script: [turn('a')] }, { id: 'l1.2', n: 2, script: [turn('b')] }] };
  const p2 = { id: 'l2', type: 'listening.p2', script: [turn('mono')], questions: [] };
  const p3 = { id: 'l3', type: 'listening.p3', questions: [{ id: 'l3.1', n: 1, script: [turn('x')] }, { id: 'l3.2', n: 2, script: [turn('y')] }] };

  it('plays every Part 1 extract twice in a row', () => {
    const plan = buildExamAudioPlan([p1]);
    expect(plan.map((s) => [s.taskIndex, s.label, s.pass])).toEqual([
      [0, 'Parte 1, extracto 1', 1],
      [0, 'Parte 1, extracto 1', 2],
      [0, 'Parte 1, extracto 2', 1],
      [0, 'Parte 1, extracto 2', 2],
    ]);
    expect(plan[0].turns.map((t) => t.text)).toEqual(['a']);
  });

  it('plays a whole part twice with 5 s between passes (Parts 2 and 4)', () => {
    const plan = buildExamAudioPlan([p1, p2]);
    const part2 = plan.filter((s) => s.taskIndex === 1);
    expect(part2.map((s) => s.pass)).toEqual([1, 2]);
    expect(part2[0].gapAfterMs).toBe(5000);
    expect(part2[1].gapAfterMs).toBeGreaterThan(5000);
  });

  it('plays the five speakers of Part 3 in order and then again', () => {
    const plan = buildExamAudioPlan([p3]);
    expect(plan).toHaveLength(2);
    expect(plan.map((s) => s.turns.map((t) => t.text).join(''))).toEqual(['xy', 'xy']);
    expect(plan[0].label).toBe('Parte 3, escucha 1 de 2');
  });

  it('labels the passes of Parts 2 and 4', () => {
    expect(buildExamAudioPlan([p1, p2]).filter((s) => s.taskIndex === 1)[0].label).toBe('Parte 2, escucha 1 de 2');
  });
});

describe('scale display', () => {
  it('places a scale score on the 80-190 axis as a percentage', () => {
    expect(scaleBandPosition(80)).toBe(0);
    expect(scaleBandPosition(190)).toBe(100);
    expect(scaleBandPosition(160)).toBeCloseTo(72.7, 1);
    expect(scaleBandPosition(50)).toBe(0);
    expect(scaleBandPosition(250)).toBe(100);
  });
  it('names the grade as the server reports it, with the CEFR level', () => {
    expect(gradeLabel({ grade: 'B', cefr: 'B2', scale: 175 })).toBe('Grado B (B2)');
    expect(gradeLabel({ grade: 'A', cefr: 'C1', scale: 182 })).toBe('Grado A (C1)');
    expect(gradeLabel({ grade: 'B1', cefr: 'B1', scale: 150 })).toBe('Nivel B1');
    expect(gradeLabel({ grade: null, cefr: null, scale: 130 })).toBe('Sin certificado');
    expect(gradeLabel({ grade: null, cefr: null, scale: 110 })).toBe('< 122 (no se informa)');
    expect(gradeLabel({ grade: null, cefr: null, scale: null })).toBe('');
  });
});
