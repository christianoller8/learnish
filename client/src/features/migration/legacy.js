import { dayKey, isValidDayKey } from '../../lib/utils/dates.js';

/**
 * One-time import of the v1 `localStorage` state (ARCHITECTURE §8.11, §6.12).
 * `sanitizeLegacyState` is pure and never throws (audit COR-04); `runLegacyMigration` talks to the API.
 * The old key is never deleted.
 */

export const LEGACY_KEY = 'b2prep_state_v2';
export const MIGRATED_KEY = 'b2prep_state_v2_migrated_at';

const ALLOWED = ['examDate', 'streak', 'lastStudyDate', 'history', 'writingText'];
const HISTORY_MAX = 400;
const WRITING_MAX = 10_000;

const isIntInRange = (value, min, max) => typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

/**
 * Keeps only the fields the server imports and drops anything malformed.
 * @param {unknown} raw  the parsed object or its JSON text
 * @param {{ today?: string }} [options]  local day key (injectable for tests)
 * @returns {{ state: { examDate?: string, streak?: number, lastStudyDate?: string, history?: { date: string, correct: number, total: number }[], writingText?: string }, ignored: string[] }}
 */
export function sanitizeLegacyState(raw, { today = dayKey() } = {}) {
  const state = {};
  const ignored = [];
  try {
    let value = raw;
    if (typeof value === 'string') value = JSON.parse(value);
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return { state, ignored: ['(todo)'] };

    for (const key of Object.keys(value)) if (!ALLOWED.includes(key)) ignored.push(key);

    if (value.examDate !== undefined) {
      if (isValidDayKey(value.examDate)) state.examDate = value.examDate;
      else ignored.push('examDate');
    }
    if (value.streak !== undefined) {
      if (isIntInRange(value.streak, 0, 3650)) state.streak = value.streak;
      else ignored.push('streak');
    }
    if (value.lastStudyDate !== undefined) {
      if (isValidDayKey(value.lastStudyDate) && value.lastStudyDate <= today) state.lastStudyDate = value.lastStudyDate;
      else ignored.push('lastStudyDate');
    }
    if (value.history !== undefined) {
      if (Array.isArray(value.history)) {
        const history = [];
        for (const item of value.history) {
          if (history.length >= HISTORY_MAX) break;
          if (item === null || typeof item !== 'object') continue;
          const { date, correct, total } = item;
          if (!isValidDayKey(date) || date > today) continue;
          if (!isIntInRange(correct, 0, 100_000) || !isIntInRange(total, 0, 100_000) || correct > total) continue;
          history.push({ date, correct, total });
        }
        if (history.length > 0) state.history = history;
        else ignored.push('history');
      } else {
        ignored.push('history');
      }
    }
    if (value.writingText !== undefined) {
      if (typeof value.writingText === 'string' && value.writingText.length <= WRITING_MAX) state.writingText = value.writingText;
      else ignored.push('writingText');
    }
  } catch {
    return { state: {}, ignored: ['(todo)'] };
  }
  return { state, ignored };
}

/**
 * Reads the raw legacy string; null when absent or when storage throws.
 * @param {Pick<Storage, 'getItem'>} [storage]
 */
export function readLegacyState(storage) {
  try {
    return (storage ?? localStorage).getItem(LEGACY_KEY);
  } catch {
    return null;
  }
}

function markMigrated(storage, now) {
  try {
    storage.setItem(MIGRATED_KEY, String(now()));
  } catch {
    /* storage blocked: the server's idempotency still protects us */
  }
}

/**
 * Imports the v1 state if this origin has one and it was not imported yet.
 * Never throws. Resolves with `{ ran, reason? , status?, summary?, rewards? }`.
 * @param {{ api: Pick<import('../../lib/api/client.js').ApiClient, 'getLegacyStatus'|'importLegacyState'>, storage?: Storage, today?: string, now?: () => number, warn?: (...args: unknown[]) => void }} options
 */
export async function runLegacyMigration({ api, storage, today, now = () => Date.now(), warn = console.warn }) {
  let store = storage;
  try {
    store ??= localStorage;
  } catch {
    return { ran: false, reason: 'no-storage' };
  }
  try {
    if (store.getItem(MIGRATED_KEY)) return { ran: false, reason: 'already-migrated' };
  } catch {
    return { ran: false, reason: 'no-storage' };
  }
  const rawText = readLegacyState(store);
  if (rawText === null) return { ran: false, reason: 'no-state' };

  const { state, ignored } = sanitizeLegacyState(rawText, { today });
  if (Object.keys(state).length === 0) {
    warn('[learnish] El estado antiguo no se puede importar (vacío o dañado). Campos ignorados:', ignored);
    return { ran: false, reason: 'nothing-valid' };
  }

  try {
    const status = await api.getLegacyStatus();
    if (status?.status === 'imported') {
      markMigrated(store, now);
      return { ran: false, reason: 'server-imported' };
    }
    const result = await api.importLegacyState(state);
    if (['imported', 'already_imported', 'nothing_to_import'].includes(result?.status)) markMigrated(store, now);
    return { ran: true, status: result?.status, summary: result?.summary, rewards: result?.rewards };
  } catch (error) {
    warn('[learnish] No se ha podido importar el estado antiguo; lo intentaré en el próximo arranque.', error);
    return { ran: false, reason: 'error' };
  }
}
