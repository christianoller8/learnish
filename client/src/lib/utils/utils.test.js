import { describe, expect, it } from 'vitest';
import {
  addDays,
  dayKey,
  daysBetween,
  formatLongDate,
  formatShortDate,
  isValidDayKey,
  msUntilMidnight,
  weekdayLetter,
} from './dates.js';
import {
  formatAgo,
  formatClock,
  formatDecimal,
  formatMinutes,
  formatNumber,
  formatPercent,
  formatStickerNumber,
  formatXp,
} from './format.js';
import { plural, pluralWord } from './plural.js';
import { countWords } from './words.js';
import { cx } from './cx.js';

describe('dates', () => {
  it('dayKey uses the local calendar day', () => {
    expect(dayKey(new Date(2026, 10, 5, 23, 59))).toBe('2026-11-05');
    expect(dayKey(new Date(2026, 0, 1, 0, 0))).toBe('2026-01-01');
  });
  it('isValidDayKey rejects impossible and malformed dates', () => {
    expect(isValidDayKey('2027-03-13')).toBe(true);
    expect(isValidDayKey('2027-02-30')).toBe(false);
    expect(isValidDayKey('2027-3-1')).toBe(false);
    expect(isValidDayKey('hoy')).toBe(false);
    expect(isValidDayKey(20270313)).toBe(false);
    expect(isValidDayKey(null)).toBe(false);
  });
  it('daysBetween is signed and survives DST changes', () => {
    expect(daysBetween('2026-11-05', '2026-11-06')).toBe(1);
    expect(daysBetween('2026-11-06', '2026-11-05')).toBe(-1);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-11-05', '2027-03-13')).toBe(128);
  });
  it('addDays moves across month and year borders', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('msUntilMidnight counts to the next local midnight', () => {
    expect(msUntilMidnight(new Date(2026, 10, 5, 23, 0, 0))).toBe(3600 * 1000);
    expect(msUntilMidnight(new Date(2026, 10, 5, 0, 0, 0))).toBe(24 * 3600 * 1000);
  });
  it('formats Spanish long and short dates', () => {
    expect(formatLongDate('2026-11-05')).toBe('jueves, 5 de noviembre');
    expect(formatLongDate('2027-03-13', { year: true })).toBe('sábado, 13 de marzo de 2027');
    expect(formatShortDate('2026-11-02')).toMatch(/^lun/);
    expect(formatLongDate('nope')).toBe('');
  });
  it('weekdayLetter gives L M X J V S D', () => {
    expect(weekdayLetter('2026-11-02')).toBe('L');
    expect(weekdayLetter('2026-11-04')).toBe('X');
    expect(weekdayLetter('2026-11-08')).toBe('D');
  });
});

describe('format (es-ES)', () => {
  it('numbers have no separator with four digits', () => {
    expect(formatNumber(3120)).toBe('3120');
    expect(formatNumber(12400)).toBe('12.400');
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(null)).toBe('—');
  });
  it('decimals use a comma and percents a non-breaking space', () => {
    expect(formatDecimal(3.14159, 1)).toBe('3,1');
    expect(formatPercent(72)).toBe('72 %');
  });
  it('minutes read naturally', () => {
    expect(formatMinutes(25)).toBe('25 min');
    expect(formatMinutes(210)).toBe('3 h 30 min');
    expect(formatMinutes(120)).toBe('2 h');
  });
  it('clock formats mm:ss and h:mm:ss', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(3600 + 61)).toBe('1:01:01');
    expect(formatClock(-5)).toBe('0:00');
  });
  it('xp and sticker numbers', () => {
    expect(formatXp(40)).toBe('+40 XP');
    expect(formatXp(-3)).toBe('-3 XP');
    expect(formatStickerNumber(2)).toBe('002');
    expect(formatStickerNumber(93)).toBe('093');
  });
  it('relative time', () => {
    expect(formatAgo(2000)).toBe('ahora mismo');
    expect(formatAgo(5000)).toBe('hace 5 s');
    expect(formatAgo(125000)).toBe('hace 2 min');
    expect(formatAgo(2 * 3600 * 1000)).toBe('hace 2 h');
  });
});

describe('plural', () => {
  it('chooses the singular only for exactly one', () => {
    expect(plural(1, 'día', 'días')).toBe('1 día');
    expect(plural(13, 'día', 'días')).toBe('13 días');
    expect(plural(0, 'día', 'días')).toBe('0 días');
    expect(plural(12400, 'palabra', 'palabras')).toBe('12.400 palabras');
    expect(pluralWord(1, 'día', 'días')).toBe('día');
    expect(pluralWord(2, 'día', 'días')).toBe('días');
  });
});

describe('countWords', () => {
  it('counts words the way the exam does', () => {
    expect(countWords('')).toBe(0);
    expect(countWords(null)).toBe(0);
    expect(countWords('  hello   world ')).toBe(2);
    expect(countWords("I don't like well-known facts")).toBe(5);
    expect(countWords('Hello, world!')).toBe(2);
    expect(countWords('Meet me at 10 am.')).toBe(5);
    expect(countWords('—  ...')).toBe(0);
    expect(countWords('one\ntwo\tthree')).toBe(3);
  });
});

describe('cx', () => {
  it('joins truthy parts', () => {
    expect(cx('a', false, null, 'b', undefined, '')).toBe('a b');
  });
});
