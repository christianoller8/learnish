// Current week and estimated study time (ARCHITECTURE §6.14). Pure.
import { weekDays } from './dates.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Fixed minutes per activity. */
export const MINUTES = { errorReview: 0.5, vocabCard: 0.15, speakingAssessment: 6, theoryRead: 5 };

/** Practice session or mini-test: elapsed minutes between 0.5 and 30. */
export function sessionMinutes(startedAt, finishedAt) {
  return clamp((finishedAt - startedAt) / 60_000, 0.5, 30);
}

/** Writing submission: elapsed minutes between 1 and 60. */
export function writingMinutes(createdAt, submittedAt) {
  return clamp((submittedAt - createdAt) / 60_000, 1, 60);
}

/** Mock paper: minutes of the paper minus the minutes left when it was submitted. */
export function mockPaperMinutes(paperMinutes, remainingMs) {
  return clamp(paperMinutes - remainingMs / 60_000, 0, paperMinutes);
}

/**
 * Monday to Sunday of the week of `today`.
 * @param {string} today
 * @param {{ day: string, xp: number, tasksCompleted: number, vocabReviews: number, minutes: number, goalMet: boolean, legacy: boolean }[]} studyDays
 */
export function buildWeek(today, studyDays) {
  const dates = weekDays(today);
  const byDay = new Map(studyDays.map((d) => [d.day, d]));
  const days = dates.map((date) => {
    const row = byDay.get(date);
    return { date, studied: Boolean(row && (row.xp > 0 || row.legacy)), goalMet: Boolean(row?.goalMet) };
  });
  const inWeek = dates.map((date) => byDay.get(date)).filter(Boolean);
  const sum = (key) => inWeek.reduce((total, row) => total + row[key], 0);
  return {
    from: dates[0],
    to: dates[6],
    days,
    tasksCompleted: sum('tasksCompleted'),
    vocabReviews: sum('vocabReviews'),
    studyMinutes: sum('minutes'),
  };
}
