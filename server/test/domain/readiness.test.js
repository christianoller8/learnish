import { describe, expect, it } from 'vitest';
import { computeReadiness, leastSquaresSlope } from '../../src/domain/readiness.js';

const TODAY = '2026-11-05';
const scales = (values) => Object.fromEntries(Object.entries(values).map(([id, scale]) => [id, { scale }]));
const THREE = scales({ reading: 150, 'use-of-english': 150, listening: 150 });
const mock = (day, overall, partialScale = overall, componentCount = 5) => ({ day, overall, partialScale, componentCount });
const run = (over = {}) => computeReadiness({ today: TODAY, target: 160, examDate: null, practice: {}, practicePrev: {}, mocks: [], ...over });

describe('leastSquaresSlope', () => {
  it('is the slope of y against x', () => {
    expect(leastSquaresSlope([[0, 10], [1, 12], [2, 14]])).toBeCloseTo(2);
    expect(leastSquaresSlope([[0, 14], [2, 10]])).toBeCloseTo(-2);
  });
  it('is null with fewer than two distinct x', () => {
    expect(leastSquaresSlope([])).toBeNull();
    expect(leastSquaresSlope([[1, 1]])).toBeNull();
    expect(leastSquaresSlope([[1, 1], [1, 5]])).toBeNull();
  });
});

describe('computeReadiness: estimate', () => {
  it('has no estimate without data', () => {
    expect(run()).toMatchObject({ status: 'insufficient-data', estimate: null, estimateSource: null, practiceEstimate: null, mockEstimate: null, gap: null });
  });

  it('practice needs 3 components with data in the window', () => {
    expect(run({ practice: scales({ reading: 150, listening: 150 }) }).practiceEstimate).toBeNull();
    expect(run({ practice: THREE }).practiceEstimate).toBe(150);
    expect(run({ practice: scales({ reading: 150, 'use-of-english': 151, listening: 152, writing: null }) }).practiceEstimate).toBe(151);
  });

  it('uses the practice mean, rounded, when it is the only source', () => {
    const result = run({ practice: scales({ reading: 150, 'use-of-english': 151, listening: 151 }) });
    expect(result).toMatchObject({ estimate: 151, estimateSource: 'practice', practiceEstimate: 151, mockEstimate: null });
  });

  it('uses the last mock of the last 60 days when it is the only source', () => {
    const result = run({ mocks: [mock('2026-10-20', 158)] });
    expect(result).toMatchObject({ estimate: 158, estimateSource: 'mock', mockEstimate: 158 });
  });

  it('ignores a mock older than 60 days (border: 60 days counts, 61 does not)', () => {
    expect(run({ mocks: [mock('2026-09-06', 158)] }).mockEstimate).toBe(158); // 60 days before
    expect(run({ mocks: [mock('2026-09-05', 158)] }).mockEstimate).toBeNull(); // 61 days
  });

  it('takes the latest mock, not the best', () => {
    expect(run({ mocks: [mock('2026-10-01', 175), mock('2026-10-25', 150)] }).mockEstimate).toBe(150);
  });

  it('falls back to the partial scale with 3 or more components, never with fewer', () => {
    expect(run({ mocks: [mock('2026-10-25', null, 155, 3)] }).mockEstimate).toBe(155);
    expect(run({ mocks: [mock('2026-10-25', null, 155, 2)] }).mockEstimate).toBeNull();
  });

  it('mixes 60 % mock and 40 % practice', () => {
    const result = run({ practice: THREE, mocks: [mock('2026-10-25', 170)] });
    expect(result).toMatchObject({ estimate: 162, estimateSource: 'mixed' }); // .6*170 + .4*150 = 162
  });
});

describe('computeReadiness: status borders around the target', () => {
  const at = (estimate, over = {}) => run({ mocks: [mock('2026-11-01', estimate)], ...over }).status;

  it.each([
    [165, 'on-track'],
    [164, 'close'],
    [155, 'close'],
    [154, 'behind'],
  ])('target 160, estimate %i -> %s', (estimate, status) => {
    expect(at(estimate)).toBe(status);
  });

  it('moves with the target', () => {
    expect(at(165, { target: 173 })).toBe('behind');
    expect(at(168, { target: 173 })).toBe('close');
    expect(at(178, { target: 173 })).toBe('on-track');
    expect(at(175, { target: 180 })).toBe('close');
  });

  it('is close when the projection reaches the target even if the estimate is lower', () => {
    const result = run({
      practice: scales({ reading: 148, 'use-of-english': 148, listening: 148 }),
      practicePrev: scales({ reading: 138, 'use-of-english': 138, listening: 138 }),
      examDate: '2027-01-14', // 10 weeks
    });
    expect(result.estimate).toBe(148);
    expect(result.trendPerWeek).toBe(2.3); // 10 / (30/7)
    expect(result.projectedAtExam).toBe(160); // 148 + 2.3 * 10 * .5 = 159.5 -> 160
    expect(result.status).toBe('close');
  });
});

describe('computeReadiness: trend', () => {
  it('is the practice change over the previous 30 days, per week with one decimal', () => {
    const result = run({
      practice: scales({ reading: 150, 'use-of-english': 150, listening: 150 }),
      practicePrev: scales({ reading: 140, 'use-of-english': 140, listening: 140 }),
    });
    expect(result.trendPerWeek).toBe(2.3);
  });

  it('can be negative', () => {
    const result = run({ practice: THREE, practicePrev: scales({ reading: 160, 'use-of-english': 160, listening: 160 }) });
    expect(result.trendPerWeek).toBe(-2.3);
  });

  it('falls back to the least squares slope of 2 or more mocks in 120 days', () => {
    const result = run({ mocks: [mock('2026-10-01', 150), mock('2026-10-15', 154), mock('2026-10-29', 158)] });
    expect(result.trendPerWeek).toBe(2); // 4 points every 2 weeks
  });

  it('ignores mocks older than 120 days', () => {
    expect(run({ mocks: [mock('2026-06-01', 150), mock('2026-10-29', 158)] }).trendPerWeek).toBeNull();
  });

  it('needs overall scores for the slope', () => {
    expect(run({ mocks: [mock('2026-10-15', null, 150, 3), mock('2026-10-29', null, 158, 3)] }).trendPerWeek).toBeNull();
  });

  it('is null with a single mock and no previous practice', () => {
    expect(run({ mocks: [mock('2026-10-29', 158)] }).trendPerWeek).toBeNull();
  });

  it('prefers the practice trend over the mock slope', () => {
    const result = run({
      practice: scales({ reading: 150, 'use-of-english': 150, listening: 150 }),
      practicePrev: scales({ reading: 140, 'use-of-english': 140, listening: 140 }),
      mocks: [mock('2026-10-01', 150), mock('2026-10-29', 170)],
    });
    expect(result.trendPerWeek).toBe(2.3);
  });
});

describe('computeReadiness: projection at the exam', () => {
  const base = { mocks: [mock('2026-11-01', 150), mock('2026-10-18', 146)] }; // slope 2/week, estimate 150
  it('needs a future exam date and an estimate', () => {
    expect(run({ ...base, examDate: null }).projectedAtExam).toBeNull();
    expect(run({ ...base, examDate: '2026-11-05' }).projectedAtExam).toBeNull();
    expect(run({ ...base, examDate: '2026-10-01' }).projectedAtExam).toBeNull();
    expect(run({ examDate: '2027-01-01' }).projectedAtExam).toBeNull();
  });

  it('adds half of the trend for the weeks to the exam', () => {
    const result = run({ ...base, examDate: '2026-12-03' }); // 4 weeks
    expect(result.daysToExam).toBe(28);
    expect(result.projectedAtExam).toBe(154); // 150 + 2*4*.5
  });

  it('caps the weeks at 12', () => {
    const result = run({ ...base, examDate: '2027-06-30' });
    expect(result.projectedAtExam).toBe(162); // 150 + 2*12*.5
  });

  it('uses a zero trend when there is none', () => {
    expect(run({ mocks: [mock('2026-11-01', 150)], examDate: '2026-12-03' }).projectedAtExam).toBe(150);
  });

  it('is clamped to [80, 190]', () => {
    const rising = [mock('2026-10-01', 170), mock('2026-11-01', 188)];
    expect(run({ mocks: rising, examDate: '2027-06-30', target: 160 }).projectedAtExam).toBe(190);
    const falling = [mock('2026-10-01', 120), mock('2026-11-01', 90)];
    expect(run({ mocks: falling, examDate: '2027-06-30' }).projectedAtExam).toBe(80);
  });

  it('exposes the exam date and days', () => {
    expect(run({ examDate: '2026-12-03' })).toMatchObject({ examDate: '2026-12-03', daysToExam: 28 });
    expect(run({ examDate: '2026-10-01' })).toMatchObject({ examDate: '2026-10-01', daysToExam: null });
    expect(run({ examDate: null })).toMatchObject({ examDate: null, daysToExam: null });
  });
});

describe('computeReadiness: components and weakest', () => {
  it('lists components with data and the weakest by gap to the target', () => {
    const result = run({ practice: scales({ reading: 150, 'use-of-english': 140, listening: 158, writing: null, speaking: null }), target: 160 });
    expect(result.components).toEqual([
      { id: 'reading', estimatedScale: 150, gap: 10 },
      { id: 'use-of-english', estimatedScale: 140, gap: 20 },
      { id: 'listening', estimatedScale: 158, gap: 2 },
    ]);
    expect(result.weakest).toBe('use-of-english');
  });

  it('has no weakest without data', () => {
    expect(run().weakest).toBeNull();
    expect(run().components).toEqual([]);
  });

  it('reports the gap to the target from the estimate', () => {
    expect(run({ mocks: [mock('2026-11-01', 150)] }).gap).toBe(10);
    expect(run({ mocks: [mock('2026-11-01', 170)] }).gap).toBe(-10);
  });
});

describe('computeReadiness: message', () => {
  it('insufficient data', () => {
    const result = run();
    expect(result.messageEs).toBe('Aún no hay datos suficientes. Haz un simulacro o practica al menos tres componentes.');
  });

  it('on track', () => {
    expect(run({ mocks: [mock('2026-11-01', 168)] }).messageEs).toBe('Vas bien: tu estimación (168) supera tu objetivo (160).');
  });

  it('close, with and without a projection', () => {
    expect(run({ mocks: [mock('2026-11-01', 156)] }).messageEs).toBe('Estás cerca: 156 de 160.');
    const withProjection = run({ mocks: [mock('2026-11-01', 156), mock('2026-10-18', 152)], examDate: '2026-12-03' });
    expect(withProjection.messageEs).toBe(`Estás cerca: 156 de 160. A este ritmo llegarías a ${withProjection.projectedAtExam} el día del examen.`);
  });

  it('behind names the weakest component', () => {
    const result = run({ practice: scales({ reading: 150, 'use-of-english': 130, listening: 150 }) });
    expect(result.status).toBe('behind');
    expect(result.messageEs).toBe('Te faltan 17 puntos: 143 de 160. Refuerza Use of English.');
  });

  it('behind without components omits the weakest sentence', () => {
    expect(run({ mocks: [mock('2026-11-01', 140)] }).messageEs).toBe('Te faltan 20 puntos: 140 de 160.');
  });
});
