import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, isValidDay, mondayOf, weekDays } from '../../src/domain/dates.js';

describe('dates', () => {
  it('validates YYYY-MM-DD days', () => {
    expect(isValidDay('2026-11-05')).toBe(true);
    expect(isValidDay('2026-02-29')).toBe(false);
    expect(isValidDay('2024-02-29')).toBe(true);
    expect(isValidDay('2026-13-01')).toBe(false);
    expect(isValidDay('26-11-05')).toBe(false);
    expect(isValidDay(20261105)).toBe(false);
    expect(isValidDay(null)).toBe(false);
  });

  it('counts calendar days, immune to daylight saving changes', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
    expect(daysBetween('2026-11-05', '2026-11-05')).toBe(0);
    expect(daysBetween('2026-11-05', '2026-11-01')).toBe(-4);
    expect(daysBetween('2025-12-31', '2026-01-01')).toBe(1);
  });

  it('adds days across months and years', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDays('2024-02-28', 2)).toBe('2024-03-01');
    expect(addDays('2026-03-28', 3)).toBe('2026-03-31');
  });

  it('finds the Monday of a week', () => {
    expect(mondayOf('2026-11-05')).toBe('2026-11-02');
    expect(mondayOf('2026-11-02')).toBe('2026-11-02');
    expect(mondayOf('2026-11-08')).toBe('2026-11-02');
    expect(mondayOf('2026-11-09')).toBe('2026-11-09');
  });

  it('lists the seven days of a week', () => {
    expect(weekDays('2026-11-05')).toEqual(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08']);
  });
});
