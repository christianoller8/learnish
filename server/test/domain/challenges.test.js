import { describe, expect, it } from 'vitest';
import {
  CHALLENGE_XP,
  buildWeekChallenges,
  challengeCatalog,
  challengeDescriptionEs,
  challengeProgress,
  challengeTitleEs,
  roundToTen,
  weekIndex,
} from '../../src/domain/challenges.js';

const EVEN_WEEK = '2026-11-02'; // week index 148
const ODD_WEEK = '2026-11-09'; // week index 149

const zero = { answers: 0, minutes: 0, goalDays: 0 };
const base = { weekStart: EVEN_WEEK, previous: zero, focusComponent: 'reading', phase: 'foundation', mocksAvailable: false, activeErrors: 0, minitestsPending: 0 };
const build = (over = {}) => buildWeekChallenges({ ...base, ...over });
const weeks = (n) => Array.from({ length: n }, (_, w) => new Date(Date.UTC(2026, 10, 2 + 7 * w)).toISOString().slice(0, 10));
const habitKinds = (over, n = 8) => new Set(weeks(n).map((weekStart) => build({ weekStart, ...over })[2].kind));

describe('weekIndex', () => {
  it('counts whole weeks from Monday 2024-01-01', () => {
    expect(weekIndex('2024-01-01')).toBe(0);
    expect(weekIndex('2024-01-08')).toBe(1);
    expect(weekIndex(EVEN_WEEK)).toBe(148);
    expect(weekIndex(ODD_WEEK)).toBe(149);
  });
});

describe('roundToTen', () => {
  it.each([[0, 0], [4, 0], [5, 10], [44, 40], [45, 50], [229.5, 230]])('%s -> %s', (value, expected) => {
    expect(roundToTen(value)).toBe(expected);
  });
});

describe('buildWeekChallenges: volume slot', () => {
  it('uses answers on even weeks and minutes on odd weeks', () => {
    expect(build({ weekStart: EVEN_WEEK })[0].kind).toBe('answers');
    expect(build({ weekStart: ODD_WEEK })[0].kind).toBe('minutes');
  });

  it('answers target: previous x 1.15 rounded to 10, between 40 and 200', () => {
    const target = (answers) => build({ weekStart: EVEN_WEEK, previous: { ...zero, answers } })[0].target;
    expect(target(0)).toBe(40);
    expect(target(30)).toBe(40); // 34.5 -> 30 -> clamped to 40
    expect(target(100)).toBe(120); // 115 -> 120
    expect(target(140)).toBe(160); // 161 -> 160
    expect(target(1000)).toBe(200);
  });

  it('minutes target: previous x 1.1 rounded to 10, between 60 and 300', () => {
    const target = (minutes) => build({ weekStart: ODD_WEEK, previous: { ...zero, minutes } })[0].target;
    expect(target(0)).toBe(60);
    expect(target(100)).toBe(110);
    expect(target(190)).toBe(210); // 209 -> 210
    expect(target(900)).toBe(300);
  });

  it('starts with no previous week at the minimum', () => {
    expect(build({ weekStart: EVEN_WEEK, previous: null })[0].target).toBe(40);
    expect(build({ weekStart: ODD_WEEK, previous: null })[0].target).toBe(60);
  });
});

describe('buildWeekChallenges: focus slot', () => {
  it.each([
    ['reading', 'component_answers', 30, { component: 'reading' }],
    ['use-of-english', 'component_answers', 30, { component: 'use-of-english' }],
    ['listening', 'component_answers', 30, { component: 'listening' }],
    ['writing', 'writing_submit', 1, {}],
    ['speaking', 'speaking_assess', 1, {}],
  ])('focus %s', (focusComponent, kind, target, params) => {
    expect(build({ focusComponent })[1]).toMatchObject({ slot: 2, kind, target, params, xp: CHALLENGE_XP });
  });
});

describe('buildWeekChallenges: habit slot', () => {
  it('rotates deterministically through the base list', () => {
    expect(build({ weekStart: EVEN_WEEK })[2].kind).toBe('goal_days');
    expect(build({ weekStart: ODD_WEEK })[2].kind).toBe('vocab_reviews');
    expect(build({ weekStart: EVEN_WEEK })[2]).toEqual(build({ weekStart: EVEN_WEEK })[2]);
  });

  it('offers error_reviews only with 10 or more active errors', () => {
    expect(habitKinds({ activeErrors: 9 }).has('error_reviews')).toBe(false);
    expect(habitKinds({ activeErrors: 10 }).has('error_reviews')).toBe(true);
  });

  it('error_reviews target is the active errors clamped to 10-40', () => {
    const target = (activeErrors) => weeks(8).map((weekStart) => build({ weekStart, activeErrors })[2]).find((i) => i.kind === 'error_reviews').target;
    expect(target(10)).toBe(10);
    expect(target(25)).toBe(25);
    expect(target(400)).toBe(40);
  });

  it('offers mock_paper only in consolidation or final with mocks available', () => {
    expect(habitKinds({ phase: 'foundation', mocksAvailable: true }).has('mock_paper')).toBe(false);
    expect(habitKinds({ phase: 'no-date', mocksAvailable: true }).has('mock_paper')).toBe(false);
    expect(habitKinds({ phase: 'consolidation', mocksAvailable: false }).has('mock_paper')).toBe(false);
    expect(habitKinds({ phase: 'consolidation', mocksAvailable: true }).has('mock_paper')).toBe(true);
    expect(habitKinds({ phase: 'final', mocksAvailable: true }).has('mock_paper')).toBe(true);
  });

  it('offers minitest_pass only while a mini-test is pending', () => {
    expect(habitKinds({ minitestsPending: 0 }).has('minitest_pass')).toBe(false);
    expect(habitKinds({ minitestsPending: 1 }).has('minitest_pass')).toBe(true);
  });

  it('cycles through every eligible habit', () => {
    const all = { activeErrors: 25, phase: 'final', mocksAvailable: true, minitestsPending: 2 };
    const found = new Map(weeks(10).map((weekStart) => [build({ weekStart, ...all })[2].kind, build({ weekStart, ...all })[2]]));
    expect([...found.keys()].sort()).toEqual(['error_reviews', 'goal_days', 'minitest_pass', 'mock_paper', 'vocab_reviews']);
    expect(found.get('mock_paper').target).toBe(1);
    expect(found.get('minitest_pass').target).toBe(1);
    expect(found.get('vocab_reviews').target).toBe(60);
  });

  it('goal_days is 5 after a week with 4 or more goal days, otherwise 4', () => {
    const target = (goalDays) => build({ weekStart: EVEN_WEEK, previous: { ...zero, goalDays } })[2].target;
    expect(target(3)).toBe(4);
    expect(target(4)).toBe(5);
    expect(target(7)).toBe(5);
  });
});

describe('buildWeekChallenges: shape', () => {
  it('returns 3 slots of 60 XP', () => {
    const items = build();
    expect(items.map((i) => i.slot)).toEqual([1, 2, 3]);
    expect(items.every((i) => i.xp === 60)).toBe(true);
    expect(CHALLENGE_XP).toBe(60);
    expect(items.every((i) => challengeCatalog.includes(i.kind))).toBe(true);
  });
});

describe('challengeTitleEs and challengeDescriptionEs', () => {
  it.each([
    ['answers', 60, {}, 'Responde 60 preguntas'],
    ['minutes', 90, {}, 'Estudia 90 minutos'],
    ['component_answers', 30, { component: 'listening' }, 'Responde 30 preguntas de Listening'],
    ['writing_submit', 1, {}, 'Entrega un Writing'],
    ['speaking_assess', 1, {}, 'Autoevalúa una parte de Speaking'],
    ['goal_days', 5, {}, 'Cumple el objetivo diario 5 días'],
    ['vocab_reviews', 60, {}, 'Repasa 60 tarjetas de vocabulario'],
    ['error_reviews', 12, {}, 'Repasa 12 errores'],
    ['mock_paper', 1, {}, 'Entrega un paper de simulacro'],
    ['minitest_pass', 1, {}, 'Aprueba un mini-test de teoría'],
  ])('%s', (kind, target, params, title) => {
    expect(challengeTitleEs(kind, target, params)).toBe(title);
    expect(challengeDescriptionEs(kind, target, params).length).toBeGreaterThan(10);
  });
});

describe('challengeProgress', () => {
  const activity = {
    answers: 12,
    answersByComponent: { reading: 5, 'use-of-english': 4, listening: 3 },
    errorReviews: 7,
    vocabReviews: 20,
    writingSubmitted: 1,
    speakingAssessed: 2,
    mockPapers: 1,
    minitestsPassed: 1,
  };
  const metrics = { activity, minutes: 45, goalDays: 3 };
  it.each([
    ['answers', {}, 12],
    ['minutes', {}, 45],
    ['component_answers', { component: 'use-of-english' }, 4],
    ['writing_submit', {}, 1],
    ['speaking_assess', {}, 2],
    ['goal_days', {}, 3],
    ['vocab_reviews', {}, 20],
    ['error_reviews', {}, 7],
    ['mock_paper', {}, 1],
    ['minitest_pass', {}, 1],
  ])('%s', (kind, params, expected) => {
    expect(challengeProgress(kind, params, metrics)).toBe(expected);
  });

  it('is 0 for an unknown kind or component', () => {
    expect(challengeProgress('nope', {}, metrics)).toBe(0);
    expect(challengeProgress('component_answers', { component: 'writing' }, metrics)).toBe(0);
  });
});
