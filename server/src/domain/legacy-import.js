// Import of the v1 state `b2prep_state_v2` (ARCHITECTURE §6.12). Pure; never throws on bad input.
import { addDays, isValidDay } from './dates.js';
import { xpFor } from './xp.js';

const MAX_HISTORY = 400;
const MAX_STREAK_DAYS = 365;
const KNOWN = new Set(['examDate', 'streak', 'lastStudyDate', 'history', 'writingText']);

const isInt = (value) => Number.isInteger(value);

/**
 * Server-side validation of what the client sends. Keeps only the fields of §6.12 that are valid.
 * @param {unknown} raw
 * @returns {{ state: object, ignored: string[] }}
 */
export function sanitizeLegacyState(raw) {
  const state = {};
  const ignored = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { state, ignored };

  for (const key of Object.keys(raw)) if (!KNOWN.has(key)) ignored.push(key);

  if ('examDate' in raw) {
    if (isValidDay(raw.examDate)) state.examDate = raw.examDate;
    else ignored.push('examDate');
  }
  if ('streak' in raw) {
    if (isInt(raw.streak) && raw.streak >= 0 && raw.streak <= 3650) state.streak = raw.streak;
    else ignored.push('streak');
  }
  if ('lastStudyDate' in raw) {
    if (isValidDay(raw.lastStudyDate)) state.lastStudyDate = raw.lastStudyDate;
    else ignored.push('lastStudyDate');
  }
  if ('history' in raw) {
    if (Array.isArray(raw.history)) {
      state.history = raw.history
        .filter((h) => h && typeof h === 'object' && isValidDay(h.date) && isInt(h.correct) && isInt(h.total) && h.correct >= 0 && h.total >= h.correct)
        .slice(0, MAX_HISTORY)
        .map((h) => ({ date: h.date, correct: h.correct, total: h.total }));
    } else ignored.push('history');
  }
  if ('writingText' in raw) {
    if (typeof raw.writingText === 'string' && raw.writingText.length <= 10_000) state.writingText = raw.writingText;
    else ignored.push('writingText');
  }
  return { state, ignored };
}

/**
 * What an import would do.
 * @param {object} state sanitised legacy state
 * @param {{ today: string, profile: { examDate: string|null } }} context
 */
export function planLegacyImport(state, { today, profile }) {
  const examDate = state.examDate && isValidDay(state.examDate) && !profile.examDate ? state.examDate : null;

  const days = new Set();
  for (const entry of state.history ?? []) {
    if (isValidDay(entry?.date) && entry.date <= today) days.add(entry.date);
  }
  if (isValidDay(state.lastStudyDate) && state.lastStudyDate <= today && isInt(state.streak) && state.streak >= 1) {
    const length = Math.min(state.streak, MAX_STREAK_DAYS);
    for (let i = 0; i < length; i += 1) days.add(addDays(state.lastStudyDate, -i));
  }
  const studyDays = [...days].sort();
  const xpGranted = xpFor('legacy_import', { days: studyDays.length }).amount;

  const notesEs = ['Las estadísticas antiguas no se importan: contaban de otra forma y se podían inflar.'];
  if (examDate) notesEs.push('Se ha copiado la fecha de tu examen.');
  if (state.examDate && !examDate && profile.examDate) notesEs.push('Ya tenías una fecha de examen: se ha conservado.');
  if (studyDays.length > 0) notesEs.push(`Se han marcado ${studyDays.length} días de estudio.`);

  return {
    examDate,
    studyDays,
    xp: xpGranted,
    nothingToImport: !examDate && studyDays.length === 0,
    summary: { examDateImported: Boolean(examDate), studyDaysImported: studyDays.length, xpGranted, notesEs },
  };
}
