import { describe, expect, it, vi } from 'vitest';
import { LEGACY_KEY, MIGRATED_KEY, readLegacyState, runLegacyMigration, sanitizeLegacyState } from './legacy.js';

const today = '2026-11-06';
const good = {
  examDate: '2027-03-13',
  streak: 5,
  lastStudyDate: '2026-11-05',
  history: [
    { date: '2026-11-04', correct: 7, total: 10 },
    { date: '2026-11-05', correct: 3, total: 4 },
  ],
  writingText: 'My draft',
};

describe('sanitizeLegacyState', () => {
  it('keeps a well-formed state untouched', () => {
    const { state, ignored } = sanitizeLegacyState(good, { today });
    expect(state).toEqual(good);
    expect(ignored).toEqual([]);
  });

  it('accepts a JSON string', () => {
    expect(sanitizeLegacyState(JSON.stringify(good), { today }).state.streak).toBe(5);
  });

  it('never throws and returns an empty state for garbage', () => {
    for (const raw of [null, undefined, 42, true, [], '{"a":', '{truncated', '"just a string"', 'null', {}]) {
      const result = sanitizeLegacyState(raw, { today });
      expect(result.state).toEqual({});
      expect(Array.isArray(result.ignored)).toBe(true);
    }
  });

  it('drops fields it does not import and reports them', () => {
    const { state, ignored } = sanitizeLegacyState({ ...good, stats: { reading: null }, todayTasks: 'oops', simulacro: { x: 1 }, practice: 3 }, { today });
    expect(state).toEqual(good);
    expect(ignored).toEqual(expect.arrayContaining(['stats', 'todayTasks', 'simulacro', 'practice']));
  });

  it('rejects a streak that is not an integer between 0 and 3650', () => {
    for (const streak of ['3', 3.5, -1, 4000, null, NaN, Infinity]) {
      const { state, ignored } = sanitizeLegacyState({ streak }, { today });
      expect(state.streak).toBeUndefined();
      expect(ignored).toContain('streak');
    }
    expect(sanitizeLegacyState({ streak: 0 }, { today }).state.streak).toBe(0);
    expect(sanitizeLegacyState({ streak: 3650 }, { today }).state.streak).toBe(3650);
  });

  it('only accepts real calendar dates', () => {
    expect(sanitizeLegacyState({ examDate: '2027-02-30' }, { today }).state.examDate).toBeUndefined();
    expect(sanitizeLegacyState({ examDate: '13/03/2027' }, { today }).state.examDate).toBeUndefined();
    expect(sanitizeLegacyState({ examDate: 20270313 }, { today }).state.examDate).toBeUndefined();
    expect(sanitizeLegacyState({ examDate: '2027-03-13' }, { today }).state.examDate).toBe('2027-03-13');
  });

  it('drops future study dates but keeps a future exam date', () => {
    const { state } = sanitizeLegacyState({ examDate: '2027-03-13', lastStudyDate: '2026-11-07', history: [{ date: '2026-11-07', correct: 1, total: 1 }, { date: '2026-11-06', correct: 1, total: 2 }] }, { today });
    expect(state.examDate).toBe('2027-03-13');
    expect(state.lastStudyDate).toBeUndefined();
    expect(state.history).toEqual([{ date: '2026-11-06', correct: 1, total: 2 }]);
  });

  it('filters broken history entries and caps the list at 400', () => {
    const broken = [null, 'x', { date: '2026-11-01' }, { date: 'bad', correct: 1, total: 2 }, { date: '2026-11-02', correct: 5, total: 2 }, { date: '2026-11-03', correct: -1, total: 2 }, { date: '2026-11-03', correct: '1', total: 2 }];
    expect(sanitizeLegacyState({ history: broken }, { today }).state.history).toBeUndefined();
    const many = Array.from({ length: 450 }, (_, i) => ({ date: '2026-01-01', correct: 1, total: i + 1 }));
    expect(sanitizeLegacyState({ history: many }, { today }).state.history).toHaveLength(400);
    expect(sanitizeLegacyState({ history: 'nope' }, { today }).ignored).toContain('history');
  });

  it('limits the writing draft to 10000 characters and requires a string', () => {
    expect(sanitizeLegacyState({ writingText: 'x'.repeat(10001) }, { today }).state.writingText).toBeUndefined();
    expect(sanitizeLegacyState({ writingText: 5 }, { today }).state.writingText).toBeUndefined();
    expect(sanitizeLegacyState({ writingText: 'x'.repeat(10000) }, { today }).state.writingText).toHaveLength(10000);
  });

  it('survives hostile prototypes', () => {
    const { state } = sanitizeLegacyState(JSON.parse('{"__proto__":{"streak":9},"streak":2}'), { today });
    expect(state).toEqual({ streak: 2 });
  });
});

function fakeStorage(entries = {}, { throwOnGet = false } = {}) {
  const data = new Map(Object.entries(entries));
  return {
    getItem: vi.fn((key) => {
      if (throwOnGet) throw new Error('blocked');
      return data.has(key) ? data.get(key) : null;
    }),
    setItem: vi.fn((key, value) => data.set(key, String(value))),
    data,
  };
}

describe('readLegacyState', () => {
  it('returns the raw string, or null when missing or storage throws', () => {
    expect(readLegacyState(fakeStorage({ [LEGACY_KEY]: '{"streak":1}' }))).toBe('{"streak":1}');
    expect(readLegacyState(fakeStorage())).toBeNull();
    expect(readLegacyState(fakeStorage({}, { throwOnGet: true }))).toBeNull();
  });
});

describe('runLegacyMigration', () => {
  const api = (overrides = {}) => ({
    getLegacyStatus: vi.fn().mockResolvedValue({ status: 'pending' }),
    importLegacyState: vi.fn().mockResolvedValue({ status: 'imported', summary: { studyDaysImported: 5 }, rewards: { xpGained: 50 } }),
    ...overrides,
  });

  it('does nothing when there is no legacy state in this origin', async () => {
    const a = api();
    expect(await runLegacyMigration({ api: a, storage: fakeStorage(), today })).toEqual({ ran: false, reason: 'no-state' });
    expect(a.importLegacyState).not.toHaveBeenCalled();
  });

  it('does nothing when it already ran in this browser', async () => {
    const a = api();
    const storage = fakeStorage({ [LEGACY_KEY]: JSON.stringify(good), [MIGRATED_KEY]: '123' });
    expect(await runLegacyMigration({ api: a, storage, today })).toEqual({ ran: false, reason: 'already-migrated' });
    expect(a.getLegacyStatus).not.toHaveBeenCalled();
  });

  it('sends nothing for corrupt or empty state and warns instead of throwing', async () => {
    const a = api();
    const warn = vi.fn();
    const result = await runLegacyMigration({ api: a, storage: fakeStorage({ [LEGACY_KEY]: '{"streak":' }), today, warn });
    expect(result).toEqual({ ran: false, reason: 'nothing-valid' });
    expect(a.importLegacyState).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
  });

  it('imports the sanitised state, writes the migrated flag and never deletes the old key', async () => {
    const a = api();
    const storage = fakeStorage({ [LEGACY_KEY]: JSON.stringify({ ...good, stats: { x: 1 } }) });
    const result = await runLegacyMigration({ api: a, storage, today, now: () => 999 });
    expect(a.importLegacyState).toHaveBeenCalledWith(good);
    expect(result).toMatchObject({ ran: true, status: 'imported', rewards: { xpGained: 50 } });
    expect(storage.data.get(MIGRATED_KEY)).toBe('999');
    expect(storage.data.get(LEGACY_KEY)).toBeDefined();
  });

  it('skips the upload when the server already imported', async () => {
    const a = api({ getLegacyStatus: vi.fn().mockResolvedValue({ status: 'imported' }) });
    const storage = fakeStorage({ [LEGACY_KEY]: JSON.stringify(good) });
    expect(await runLegacyMigration({ api: a, storage, today })).toMatchObject({ ran: false, reason: 'server-imported' });
    expect(a.importLegacyState).not.toHaveBeenCalled();
    expect(storage.data.has(MIGRATED_KEY)).toBe(true);
  });

  it('keeps retrying later when the server is unreachable (no flag)', async () => {
    const a = api({ getLegacyStatus: vi.fn().mockRejectedValue(new Error('down')) });
    const storage = fakeStorage({ [LEGACY_KEY]: JSON.stringify(good) });
    const result = await runLegacyMigration({ api: a, storage, today });
    expect(result).toMatchObject({ ran: false, reason: 'error' });
    expect(storage.data.has(MIGRATED_KEY)).toBe(false);
  });
});
