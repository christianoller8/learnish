import { describe, expect, it } from 'vitest';
import { historySummary, historyView, weekRangeLabel } from './challengesUtils.js';

describe('weekRangeLabel', () => {
  it('writes the Monday to Sunday range', () => {
    expect(weekRangeLabel('2026-10-26')).toBe('26 oct – 1 nov');
    expect(weekRangeLabel('2026-11-02')).toBe('2 nov – 8 nov');
  });
});

describe('historyView', () => {
  it('turns each week into dots, a count and its XP', () => {
    const [week] = historyView([{ weekStart: '2026-10-26', completed: 2, total: 3, xp: 120 }]);
    expect(week).toMatchObject({ key: '2026-10-26', label: '26 oct – 1 nov', countText: '2 de 3', xp: 120, perfect: false });
    expect(week.dots).toEqual([true, true, false]);
  });
  it('marks a week with every challenge done', () => {
    expect(historyView([{ weekStart: '2026-10-19', completed: 3, total: 3, xp: 180 }])[0].perfect).toBe(true);
  });
  it('does not call an empty week perfect', () => {
    expect(historyView([{ weekStart: '2026-10-12', completed: 0, total: 0, xp: 0 }])[0].perfect).toBe(false);
  });
});

describe('historySummary', () => {
  it('adds up the challenges and XP of the weeks shown', () => {
    expect(
      historySummary([
        { weekStart: 'a', completed: 2, total: 3, xp: 120 },
        { weekStart: 'b', completed: 3, total: 3, xp: 180 },
      ]),
    ).toEqual({ completed: 5, total: 6, xp: 300, text: '5 de 6 retos superados · 300 XP' });
  });
  it('is null without history', () => {
    expect(historySummary([])).toBeNull();
  });
});
