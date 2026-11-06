import { describe, expect, it } from 'vitest';
import { GOAL_BONUS_XP, XP_SOURCES, idempotencyKey, labelEs, xpFor, xpItem, xpForAcceptance } from '../../src/domain/xp.js';

describe('xpFor: table of ARCHITECTURE §6.4', () => {
  it('questions, first attempt', () => {
    expect(xpFor('question', { isFirstAttempt: true, score: 1, maxScore: 1 })).toEqual({ source: 'question_first', amount: 10 });
    expect(xpFor('question', { isFirstAttempt: true, score: 2, maxScore: 2 })).toEqual({ source: 'question_first', amount: 10 });
    expect(xpFor('question', { isFirstAttempt: true, score: 1, maxScore: 2 })).toEqual({ source: 'question_first', amount: 6 });
    expect(xpFor('question', { isFirstAttempt: true, score: 0, maxScore: 1 })).toEqual({ source: 'question_first', amount: 2 });
  });

  it('questions, repeated', () => {
    expect(xpFor('question', { isFirstAttempt: false, score: 1, maxScore: 1 })).toEqual({ source: 'question_review', amount: 4 });
    expect(xpFor('question', { isFirstAttempt: false, score: 0, maxScore: 1 })).toEqual({ source: 'question_review', amount: 1 });
    expect(xpFor('question', { isFirstAttempt: false, score: 1, maxScore: 2 })).toEqual({ source: 'question_review', amount: 1 });
  });

  it('task, mini-test and theory', () => {
    expect(xpFor('task_complete', { first: true })).toEqual({ source: 'task_complete', amount: 5 });
    expect(xpFor('task_complete', { first: false })).toEqual({ source: 'task_complete', amount: 2 });
    expect(xpFor('minitest_pass')).toEqual({ source: 'minitest_pass', amount: 15 });
    expect(xpFor('theory_read')).toEqual({ source: 'theory_read', amount: 5 });
  });

  it('writing', () => {
    expect(xpFor('writing_submit', { first: true })).toEqual({ source: 'writing_submit', amount: 40 });
    expect(xpFor('writing_submit', { first: false })).toEqual({ source: 'writing_submit', amount: 15 });
    expect(xpFor('writing_in_range', { wordCount: 140 }).amount).toBe(10);
    expect(xpFor('writing_in_range', { wordCount: 190 }).amount).toBe(10);
    expect(xpFor('writing_in_range', { wordCount: 139 }).amount).toBe(0);
    expect(xpFor('writing_in_range', { wordCount: 191 }).amount).toBe(0);
    expect(xpFor('writing_self_assess')).toEqual({ source: 'writing_self_assess', amount: 10 });
  });

  it('speaking, flashcards and mocks', () => {
    expect(xpFor('speaking_assess', { first: true }).amount).toBe(25);
    expect(xpFor('speaking_assess', { first: false }).amount).toBe(10);
    expect(xpFor('flashcard_review').amount).toBe(2);
    expect(xpFor('mock_paper', { firstSession: true }).amount).toBe(50);
    expect(xpFor('mock_paper', { firstSession: false }).amount).toBe(20);
    expect(xpFor('mock_complete').amount).toBe(100);
    expect(xpFor('daily_goal').amount).toBe(15);
    expect(GOAL_BONUS_XP).toBe(15);
  });

  it('legacy import: 10 per day, capped at 1000', () => {
    expect(xpFor('legacy_import', { days: 0 }).amount).toBe(0);
    expect(xpFor('legacy_import', { days: 12 }).amount).toBe(120);
    expect(xpFor('legacy_import', { days: 100 }).amount).toBe(1000);
    expect(xpFor('legacy_import', { days: 500 }).amount).toBe(1000);
  });

  it('rejects unknown kinds', () => {
    expect(() => xpFor('nope')).toThrow(/Unknown XP kind/);
  });
});

describe('xpForAcceptance: "mine is valid"', () => {
  it('pays the difference up to the full table amount', () => {
    expect(xpForAcceptance({ isFirstAttempt: true, score: 0, maxScore: 1 })).toBe(8);
    expect(xpForAcceptance({ isFirstAttempt: true, score: 1, maxScore: 2 })).toBe(4);
    expect(xpForAcceptance({ isFirstAttempt: false, score: 0, maxScore: 1 })).toBe(3);
    expect(xpForAcceptance({ isFirstAttempt: true, score: 1, maxScore: 1 })).toBe(0);
  });
});

describe('xpFor: v2.1 sources', () => {
  it('pays generated-exercise questions as review: 4 for a full score, 1 otherwise', () => {
    expect(xpFor('ai_practice', { score: 1, maxScore: 1 })).toEqual({ source: 'ai_practice', amount: 4 });
    expect(xpFor('ai_practice', { score: 2, maxScore: 2 })).toEqual({ source: 'ai_practice', amount: 4 });
    expect(xpFor('ai_practice', { score: 1, maxScore: 2 })).toEqual({ source: 'ai_practice', amount: 1 });
    expect(xpFor('ai_practice', { score: 0, maxScore: 1 })).toEqual({ source: 'ai_practice', amount: 1 });
  });

  it('pays a weekly challenge with the XP the challenge announces', () => {
    expect(xpFor('weekly_challenge', { xp: 30 })).toEqual({ source: 'weekly_challenge', amount: 30 });
    expect(xpFor('weekly_challenge', { xp: 0 })).toEqual({ source: 'weekly_challenge', amount: 0 });
  });

  it('labels both sources in Spanish', () => {
    expect(XP_SOURCES).toEqual(expect.arrayContaining(['ai_practice', 'weekly_challenge']));
    expect(labelEs('ai_practice')).toBe('Pregunta de un ejercicio generado por IA');
    expect(labelEs('weekly_challenge')).toBe('Reto semanal superado');
  });
});

describe('labels and keys', () => {
  it('has a Spanish label for every source', () => {
    for (const source of XP_SOURCES) expect(labelEs(source), source).toMatch(/\S/);
    expect(labelEs('question_first')).toBe('Pregunta respondida');
    expect(labelEs('daily_goal')).toBe('Objetivo diario cumplido');
  });

  it('builds items with their label', () => {
    expect(xpItem('daily_goal', 15)).toEqual({ source: 'daily_goal', amount: 15, labelEs: 'Objetivo diario cumplido' });
  });

  it('builds idempotency keys', () => {
    expect(idempotencyKey('attempt', 12)).toBe('attempt:12');
    expect(idempotencyKey('mock_paper', 3, 'rue')).toBe('mock_paper:3:rue');
    expect(idempotencyKey('legacy_import')).toBe('legacy_import');
  });
});
