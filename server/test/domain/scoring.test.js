import { describe, expect, it } from 'vitest';
import { estimatedScale, gradeOf, overallScale, rawToScale, scaleLabel, speakingRaw, writingTotal } from '../../src/domain/scoring.js';

describe('rawToScale: anchors 122/140/160/180 and 190 at the maximum', () => {
  const anchors = {
    reading: [[0, 80], [10, 122], [16, 140], [24, 160], [37, 180], [42, 190]],
    'use-of-english': [[0, 80], [7, 122], [11, 140], [18, 160], [24, 180], [28, 190]],
    writing: [[0, 80], [10, 122], [16, 140], [24, 160], [34, 180], [40, 190]],
    listening: [[0, 80], [8, 122], [12, 140], [18, 160], [27, 180], [30, 190]],
    speaking: [[0, 80], [14, 122], [24, 140], [36, 160], [54, 180], [60, 190]],
  };
  for (const [component, points] of Object.entries(anchors)) {
    it(`${component}: exact at every anchor`, () => {
      for (const [raw, scale] of points) expect(rawToScale(component, raw), `${component} ${raw}`).toBe(scale);
    });
  }

  it('interpolates linearly between anchors and rounds', () => {
    expect(rawToScale('reading', 13)).toBe(131);
    expect(rawToScale('reading', 5)).toBe(101);
    expect(rawToScale('reading', 40)).toBe(186);
    expect(rawToScale('use-of-english', 9)).toBe(131);
    expect(rawToScale('listening', 15)).toBe(150);
  });

  it('stays inside 80-190', () => {
    expect(rawToScale('reading', -5)).toBe(80);
    expect(rawToScale('reading', 99)).toBe(190);
  });

  it('rejects unknown components', () => {
    expect(() => rawToScale('nope', 3)).toThrow(/Unknown component/);
  });
});

describe('estimatedScale', () => {
  it('needs 10 answers for objective components and one task for Writing and Speaking', () => {
    expect(estimatedScale('reading', 0.5, 9)).toBeNull();
    expect(estimatedScale('reading', 24 / 42, 10)).toBe(160);
    expect(estimatedScale('writing', 0.4, 0)).toBeNull();
    expect(estimatedScale('writing', 24 / 40, 1)).toBe(160);
    expect(estimatedScale('speaking', 0.6, 1)).toBe(160);
    expect(estimatedScale('listening', 0.6, 30)).toBe(rawToScale('listening', 18));
  });
});

describe('overallScale', () => {
  const five = (v) => ({ reading: v, 'use-of-english': v, writing: v, listening: v, speaking: v });

  it('is the rounded mean of the five components', () => {
    expect(overallScale({ ...five(160), reading: 161 })).toEqual({ overall: 160, partialScale: 160, partial: false });
    expect(overallScale({ reading: 180, 'use-of-english': 170, writing: 160, listening: 150, speaking: 141 })).toEqual({ overall: 160, partialScale: 160, partial: false });
  });

  it('is null with missing components, with a partial mean of the available ones', () => {
    expect(overallScale({ reading: 170, 'use-of-english': 160, writing: null, listening: 150, speaking: undefined })).toEqual({ overall: null, partialScale: 160, partial: true });
  });

  it('has nothing without components', () => {
    expect(overallScale({})).toEqual({ overall: null, partialScale: null, partial: true });
  });
});

describe('gradeOf: borders', () => {
  it.each([
    [190, 'A', 'C1'], [180, 'A', 'C1'], [179, 'B', 'B2'], [173, 'B', 'B2'], [172, 'C', 'B2'], [160, 'C', 'B2'],
    [159, 'B1', 'B1'], [140, 'B1', 'B1'], [139, null, null], [80, null, null],
  ])('%i -> %s (%s)', (scale, grade, cefr) => {
    expect(gradeOf(scale)).toEqual({ grade, cefr });
  });

  it('is empty without a scale', () => {
    expect(gradeOf(null)).toEqual({ grade: null, cefr: null });
  });
});

describe('scaleLabel', () => {
  it('hides scores below 122', () => {
    expect(scaleLabel(121)).toBe('< 122 (no se informa)');
    expect(scaleLabel(122)).toBe('122');
    expect(scaleLabel(null)).toBe('—');
  });
});

describe('rubric totals', () => {
  it('adds the four writing criteria (0-20)', () => {
    expect(writingTotal({ content: 5, communicativeAchievement: 4, organisation: 3, language: 2 })).toBe(14);
  });

  it('computes the speaking raw score as 2·(GV+DM+P+IC) + 4·GA (0-60)', () => {
    expect(speakingRaw({ grammarVocabulary: 5, discourseManagement: 5, pronunciation: 5, interactiveCommunication: 5, globalAchievement: 5 })).toBe(60);
    expect(speakingRaw({ grammarVocabulary: 3, discourseManagement: 4, pronunciation: 2, interactiveCommunication: 3, globalAchievement: 3 })).toBe(36);
    expect(speakingRaw({ grammarVocabulary: 0, discourseManagement: 0, pronunciation: 0, interactiveCommunication: 0, globalAchievement: 0 })).toBe(0);
  });
});
