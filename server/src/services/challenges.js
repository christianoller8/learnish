// ChallengeService: three rule-based weekly challenges (MEJORAS R20). The rules live in domain/challenges.js; this service
// reads the week's activity, creates the week once and tells GamificationService which challenges were just reached.
import { COMPONENT_IDS } from '../domain/components.js';
import { addDays, daysBetween, mondayOf } from '../domain/dates.js';
import {
  buildWeekChallenges, challengeDescriptionEs, challengeProgress, challengeTitleEs,
} from '../domain/challenges.js';
import { focusComponent as pickFocus, phaseFor } from '../domain/plan.js';

const PASS_RATIO = 0.8;

/**
 * @param {{ adapters: object, clock: object, progress?: { componentEstimates(): object } }} deps
 */
export function createChallengeService({ adapters, clock, progress }) {
  const { challenges, studyDays, srs, content, attempts, profile } = adapters;

  /** Activity and study-day totals of a Monday-to-Sunday week. */
  function metricsOf(weekStart) {
    const weekEnd = addDays(weekStart, 6);
    const rows = studyDays.listRange(weekStart, weekEnd);
    return {
      activity: challenges.weekActivity(weekStart, weekEnd),
      minutes: rows.reduce((total, row) => total + (row.minutes ?? 0), 0),
      goalDays: rows.filter((row) => row.goalMet).length,
    };
  }

  function minitestsPending() {
    const ids = content.listTheory().map((page) => page.payload?.miniTestTaskId).filter(Boolean);
    if (ids.length === 0) return 0;
    const passed = new Set(attempts.taskProgress(ids).filter((row) => row.bestMax && row.bestScore / row.bestMax >= PASS_RATIO).map((row) => row.taskId));
    return ids.filter((id) => !passed.has(id)).length;
  }

  function create(weekStart, today, at) {
    const previousStart = addDays(weekStart, -7);
    const previous = metricsOf(previousStart);
    const errors = srs.summary('error', today);
    const examDate = profile.get().examDate;
    const estimates = progress?.componentEstimates() ?? {};
    return challenges.createWeek(
      weekStart,
      buildWeekChallenges({
        weekStart,
        previous: { answers: previous.activity.answers, minutes: previous.minutes, goalDays: previous.goalDays },
        focusComponent: pickFocus(estimates),
        phase: phaseFor(examDate ? daysBetween(today, examDate) : null),
        mocksAvailable: content.listExams().length > 0,
        activeErrors: Math.max(0, errors.total - errors.retired),
        minitestsPending: minitestsPending(),
      }),
      at,
    );
  }

  /** Creates the week of `day` the first time it is asked for (never overwrites) and returns its challenges. */
  function ensureWeek(day = clock.today(), at = clock.now()) {
    const weekStart = mondayOf(day);
    const existing = challenges.getWeek(weekStart);
    if (existing.length > 0) return existing;
    create(weekStart, day, at);
    return challenges.getWeek(weekStart);
  }

  const toView = (record, metrics) => {
    const progressNow = challengeProgress(record.kind, record.params, metrics);
    return {
      weekStart: record.weekStart,
      slot: record.slot,
      kind: record.kind,
      titleEs: challengeTitleEs(record.kind, record.target, record.params),
      descriptionEs: challengeDescriptionEs(record.kind, record.target, record.params),
      component: record.params?.component && COMPONENT_IDS.includes(record.params.component) ? record.params.component : null,
      target: record.target,
      progress: Math.min(progressNow, record.target),
      xp: record.xp,
      completedAt: record.completedAt,
    };
  };

  /** GET /api/challenges/week */
  function week() {
    const today = clock.today();
    const records = ensureWeek(today);
    const weekStart = mondayOf(today);
    const metrics = metricsOf(weekStart);
    return {
      weekStart,
      weekEnd: addDays(weekStart, 6),
      daysLeft: daysBetween(today, addDays(weekStart, 6)),
      items: records.map((record) => toView(record, metrics)),
    };
  }

  /** GET /api/challenges/history */
  function history(weeks = 8) {
    return { items: challenges.listWeeks(weeks) };
  }

  /**
   * Challenges of the current week that reached their target and are not completed yet.
   * Creates the week first. Does not mutate anything else: the caller completes each one and pays its XP.
   * @returns {{ weekStart: string, slot: number, kind: string, titleEs: string, xp: number }[]}
   */
  function reached(day, at) {
    const records = ensureWeek(day, at);
    const pending = records.filter((record) => record.completedAt === null);
    if (pending.length === 0) return [];
    const metrics = metricsOf(mondayOf(day));
    return pending
      .filter((record) => challengeProgress(record.kind, record.params, metrics) >= record.target)
      .map((record) => ({ weekStart: record.weekStart, slot: record.slot, kind: record.kind, titleEs: challengeTitleEs(record.kind, record.target, record.params), xp: record.xp }));
  }

  const complete = (weekStart, slot, at) => challenges.complete(weekStart, slot, at);

  return { ensureWeek, week, history, reached, complete };
}
