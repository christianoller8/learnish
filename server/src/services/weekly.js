// Weekly summary of the last finished week (MEJORAS R11).
import { BADGES } from '../domain/badges.js';
import { COMPONENT_IDS } from '../domain/components.js';
import { addDays, isValidDay, localDayOf, mondayOf } from '../domain/dates.js';
import { lastFinishedWeek, weekHeadlineEs } from '../domain/weekly.js';
import { invalid } from './common.js';

const round4 = (value) => Math.round(value * 10_000) / 10_000;

/**
 * @param {{ adapters: object, clock: object, gamification: { album(): object } }} deps
 */
export function createWeeklyService({ adapters, clock, gamification }) {
  const { attempts, studyDays, writing, speaking, badges, challenges, streakFreezes } = adapters;

  /** Everything a week is made of, without the comparison. */
  function figures(weekStart) {
    const weekEnd = addDays(weekStart, 6);
    const rows = studyDays.listRange(weekStart, weekEnd);
    const activity = challenges.weekActivity(weekStart, weekEnd);
    const sum = (key) => rows.reduce((total, row) => total + (row[key] ?? 0), 0);

    const perComponent = new Map();
    for (const row of attempts.firstAttemptsByWeek({ sinceDay: weekStart }).filter((r) => r.weekStart === weekStart)) {
      perComponent.set(row.component, { count: row.count, score: row.score, max: row.maxScore });
    }
    const firstWriting = writing.listFirstSubmissions({ sinceDay: weekStart }).filter((s) => s.selfTotal !== null && s.submittedDay <= weekEnd);
    if (firstWriting.length) perComponent.set('writing', { count: firstWriting.length, score: firstWriting.reduce((t, s) => t + s.selfTotal / 20, 0), max: firstWriting.length });
    const firstSpeaking = speaking.listFirstAssessments({ sinceDay: weekStart }).filter((a) => a.dayKey <= weekEnd);
    if (firstSpeaking.length) perComponent.set('speaking', { count: firstSpeaking.length, score: firstSpeaking.reduce((t, a) => t + a.rawTotal / 60, 0), max: firstSpeaking.length });

    const objective = ['reading', 'use-of-english', 'listening'].map((id) => perComponent.get(id)).filter(Boolean);
    const count = objective.reduce((t, c) => t + c.count, 0);
    const maxScore = objective.reduce((t, c) => t + c.max, 0);
    return {
      weekEnd,
      studiedDays: rows.filter((r) => r.xp > 0 || r.legacy).length,
      goalMetDays: rows.filter((r) => r.goalMet).length,
      xp: sum('xp'),
      minutes: sum('minutes'),
      tasksCompleted: sum('tasksCompleted'),
      vocabReviews: activity.vocabReviews,
      errorReviews: activity.errorReviews,
      firstAttempts: { count, accuracy: maxScore > 0 ? round4(objective.reduce((t, c) => t + c.score, 0) / maxScore) : null },
      components: COMPONENT_IDS.filter((id) => perComponent.has(id)).map((id) => {
        const c = perComponent.get(id);
        return { id, count: c.count, accuracy: round4(c.score / c.max) };
      }),
    };
  }

  /**
   * @param {string} [week] Monday of a finished week; the last finished week by default
   */
  function weekly(week) {
    const today = clock.today();
    const weekStart = week ?? lastFinishedWeek(today);
    if (!isValidDay(weekStart) || mondayOf(weekStart) !== weekStart) throw invalid('La semana debe empezar en lunes.');
    if (addDays(weekStart, 6) >= today) throw invalid('Esa semana todavía no ha terminado.');

    const current = figures(weekStart);
    const before = figures(addDays(weekStart, -7));
    const hadActivity = before.studiedDays > 0 || before.firstAttempts.count > 0;

    const inWeek = (ms) => {
      const day = localDayOf(ms);
      return day >= weekStart && day <= current.weekEnd;
    };
    const stickers = gamification.album().pages.flatMap((page) => page.stickers).filter((s) => s.obtainedAt !== null && inWeek(s.obtainedAt)).length;
    const unlocked = badges.listUnlocked().filter((b) => inWeek(b.unlockedAt)).flatMap((b) => {
      const badge = BADGES.find((candidate) => candidate.id === b.badgeId);
      return badge ? [{ id: badge.id, name: badge.name, tier: badge.tier }] : [];
    });
    const items = challenges.getWeek(weekStart);
    const frozen = streakFreezes.listUsedDays().filter((day) => day >= weekStart && day <= current.weekEnd);

    return {
      weekStart,
      weekEnd: current.weekEnd,
      studiedDays: current.studiedDays,
      frozenDays: frozen.length,
      goalMetDays: current.goalMetDays,
      xp: current.xp,
      minutes: current.minutes,
      tasksCompleted: current.tasksCompleted,
      vocabReviews: current.vocabReviews,
      errorReviews: current.errorReviews,
      firstAttempts: { count: current.firstAttempts.count, accuracy: current.firstAttempts.accuracy ?? 0 },
      components: current.components,
      stickers,
      badges: unlocked,
      challenges: { completed: items.filter((c) => c.completedAt !== null).length, total: items.length },
      previous: hadActivity ? { xp: before.xp, minutes: before.minutes, firstAttempts: before.firstAttempts.count, accuracy: before.firstAttempts.accuracy ?? 0 } : null,
      headlineEs: weekHeadlineEs({
        weekStart,
        studiedDays: current.studiedDays,
        xp: current.xp,
        accuracy: current.firstAttempts.accuracy,
        previousAccuracy: hadActivity ? before.firstAttempts.accuracy : null,
      }),
    };
  }

  return { weekly };
}
