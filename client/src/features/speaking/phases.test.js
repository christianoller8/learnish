import { describe, expect, it } from 'vitest';
import { SPEAKING_CRITERIA, speakingRaw } from './rubric.js';
import { buildPhases, formatPhaseSeconds, partTitle, totalSeconds } from './phases.js';

describe('buildPhases (ARCHITECTURE §8.13 timings)', () => {
  it('Part 1: one 20 s answer per question', () => {
    const phases = buildPhases({ type: 'speaking.p1', questions: ['a?', 'b?', 'c?'] });
    expect(phases).toHaveLength(3);
    expect(phases.every((p) => p.seconds === 20 && p.recordable)).toBe(true);
    expect(phases.map((p) => p.promptIndex)).toEqual([0, 1, 2]);
    expect(phases[1].text).toBe('b?');
    expect(phases[0].label).toBe('Pregunta 1 de 3');
  });

  it('Part 2: 60 s long turn, then 30 s for the partner question', () => {
    const phases = buildPhases({ type: 'speaking.p2', question: 'Why?', followUp: 'Which one?' });
    expect(phases.map((p) => [p.id, p.seconds, p.promptIndex])).toEqual([
      ['long-turn', 60, 0],
      ['follow-up', 30, 1],
    ]);
    expect(phases[0].text).toBe('Why?');
    expect(phases[1].text).toBe('Which one?');
  });

  it('Part 3: 15 s of reading (not recorded), 120 s of conversation, 60 s to decide', () => {
    const phases = buildPhases({ type: 'speaking.p3', centralQuestion: 'How?', decisionQuestion: 'Which two?' });
    expect(phases.map((p) => [p.id, p.seconds, p.recordable])).toEqual([
      ['read', 15, false],
      ['discuss', 120, true],
      ['decide', 60, true],
    ]);
    expect(phases[1].promptIndex).toBe(0);
    expect(phases[2].promptIndex).toBe(1);
  });

  it('Part 4: 40 s per question', () => {
    const phases = buildPhases({ type: 'speaking.p4', questions: ['x?', 'y?'] });
    expect(phases.map((p) => p.seconds)).toEqual([40, 40]);
  });

  it('copes with a task without a follow-up question', () => {
    expect(buildPhases({ type: 'speaking.p2', question: 'Why?' })).toHaveLength(1);
    expect(buildPhases({ type: 'speaking.p9' })).toEqual([]);
  });
});

describe('helpers', () => {
  it('adds up the time of a part and formats it', () => {
    expect(totalSeconds(buildPhases({ type: 'speaking.p3', centralQuestion: 'a', decisionQuestion: 'b' }))).toBe(195);
    expect(formatPhaseSeconds(60)).toBe('1 minuto');
    expect(formatPhaseSeconds(90)).toBe('1 min 30 s');
    expect(formatPhaseSeconds(20)).toBe('20 s');
    expect(formatPhaseSeconds(120)).toBe('2 minutos');
  });
  it('names each part', () => {
    expect(partTitle('speaking.p2')).toBe('Long turn');
    expect(partTitle('speaking.p4')).toBe('Discussion');
  });
});

describe('Speaking rubric', () => {
  it('has the five official criteria in order', () => {
    expect(SPEAKING_CRITERIA.map((c) => c.id)).toEqual(['grammarVocabulary', 'discourseManagement', 'pronunciation', 'interactiveCommunication', 'globalAchievement']);
  });
  it('computes the raw score as 2·(GV + DM + P + IC) + 4·GA (max 60)', () => {
    const all5 = { grammarVocabulary: 5, discourseManagement: 5, pronunciation: 5, interactiveCommunication: 5, globalAchievement: 5 };
    expect(speakingRaw(all5)).toBe(60);
    expect(speakingRaw({ grammarVocabulary: 3, discourseManagement: 3, pronunciation: 3, interactiveCommunication: 3, globalAchievement: 3 })).toBe(36);
    expect(speakingRaw({ grammarVocabulary: 4, discourseManagement: 3, pronunciation: 2, interactiveCommunication: 5, globalAchievement: 1 })).toBe(32);
    expect(speakingRaw({})).toBe(0);
  });
});
