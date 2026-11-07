// ProgressService: summary by the five components, by type, and daily history (ARCHITECTURE §6.1, §7.6).
import { accuracy, criterionAccuracy } from '../domain/attempt-rules.js';
import { COMPONENT_IDS, COMPONENT_LABELS, componentOfType, typeNameEs } from '../domain/components.js';
import { addDays, localDayOf, mondayOf } from '../domain/dates.js';
import { focusComponent } from '../domain/plan.js';
import { computeReadiness } from '../domain/readiness.js';
import { estimatedScale } from '../domain/scoring.js';

const OBJECTIVE_COMPONENTS = ['reading', 'use-of-english', 'listening'];

const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

export function createProgressService({ adapters, clock }) {
  const { attempts, studyDays, writing, speaking, srs, exams, content, profile } = adapters;

  const sinceDayFor = (days) => (days ? addDays(clock.today(), -(days - 1)) : undefined);

  /** Accuracy, count and estimated scale per component (first attempts only). */
  function componentStats(sinceDay) {
    const byComponent = new Map(attempts.aggregateFirstAttempts({ by: 'component', sinceDay }).map((row) => [row.key, row]));
    const first = writing.listFirstSubmissions({ sinceDay }).filter((s) => s.selfTotal !== null);
    const assessed = speaking.listFirstAssessments({ sinceDay });
    const stats = {};
    for (const id of OBJECTIVE_COMPONENTS) {
      const row = byComponent.get(id);
      stats[id] = { accuracy: row ? accuracy(row.score, row.maxScore) : 0, count: row ? row.count : 0, averageCriterion: null };
    }
    stats.writing = {
      accuracy: criterionAccuracy(first.map((s) => s.selfTotal), 20),
      count: first.length,
      averageCriterion: first.length ? mean(first.map((s) => s.selfTotal / 4)) : null,
    };
    stats.speaking = {
      accuracy: criterionAccuracy(assessed.map((a) => a.rawTotal), 60),
      count: assessed.length,
      averageCriterion: assessed.length ? mean(assessed.map((a) => mean(Object.values(a.scores)))) : null,
    };
    for (const id of COMPONENT_IDS) stats[id].estimatedScale = estimatedScale(id, stats[id].accuracy, stats[id].count);
    return stats;
  }

  /** `{ component: {scale, count} }` over the whole history, for the plan. */
  function componentEstimates() {
    const stats = componentStats(undefined);
    return Object.fromEntries(COMPONENT_IDS.map((id) => [id, { scale: stats[id].estimatedScale, count: stats[id].count }]));
  }

  function typeRows(sinceDay) {
    const byType = new Map(attempts.aggregateFirstAttempts({ by: 'type', sinceDay }).map((row) => [row.key, row]));
    const practice = content.listTasks({ pool: 'practice' });
    const types = [...new Set(practice.map((t) => t.type))];
    const progress = new Map(attempts.taskProgress(practice.map((t) => t.id)).map((p) => [p.taskId, p]));
    const firstSubmissions = writing.listFirstSubmissions({ sinceDay });
    const firstAssessments = speaking.listFirstAssessments({ sinceDay }).filter((a) => a.scope === 'task');
    return types.map((type) => {
      const tasks = practice.filter((t) => t.type === type);
      const component = componentOfType(type);
      let acc = 0;
      let count = 0;
      let completed = 0;
      if (component === 'writing') {
        const own = firstSubmissions.filter((s) => content.getTask(s.taskId)?.type === type && s.selfTotal !== null);
        acc = criterionAccuracy(own.map((s) => s.selfTotal), 20);
        count = own.length;
        completed = tasks.filter((t) => writing.hasSubmitted(t.id)).length;
      } else if (component === 'speaking') {
        const own = firstAssessments.filter((a) => content.getTask(a.taskId)?.type === type);
        acc = criterionAccuracy(own.map((a) => a.rawTotal), 60);
        count = own.length;
        completed = tasks.filter((t) => speaking.hasFirstAssessment(t.id)).length;
      } else {
        const row = byType.get(type);
        acc = row ? accuracy(row.score, row.maxScore) : 0;
        count = row ? row.count : 0;
        completed = tasks.filter((t) => (progress.get(t.id)?.completedSessions ?? 0) > 0).length;
      }
      return { type, component, titleEs: typeNameEs(type), accuracy: acc, count, tasksCompleted: completed, tasksTotal: tasks.length };
    });
  }

  function mockResults() {
    return exams.listSessions({ status: 'completed' }).map((session) => {
      const components = {};
      for (const result of exams.listPaperResults(session.id)) Object.assign(components, result.components);
      const scales = Object.values(components).map((c) => c.scale).filter((scale) => typeof scale === 'number');
      return {
        sessionId: session.id,
        examId: session.examId,
        examTitle: content.getExam(session.examId)?.title ?? session.examId,
        finishedAt: session.finishedAt,
        overall: session.overallScale,
        // Mean of the components that were scored, also for a mock with a pending Writing or Speaking (R7).
        partialScale: scales.length ? Math.round(scales.reduce((a, b) => a + b, 0) / scales.length) : null,
        grade: session.grade ?? null,
        components,
      };
    });
  }

  function summary(days) {
    const sinceDay = sinceDayFor(days);
    const stats = componentStats(sinceDay);
    const components = COMPONENT_IDS.map((id) => ({
      id,
      labelEs: COMPONENT_LABELS[id],
      accuracy: stats[id].accuracy,
      count: stats[id].count,
      estimatedScale: stats[id].estimatedScale,
      averageCriterion: stats[id].averageCriterion,
    }));
    const types = typeRows(sinceDay);

    const allDays = studyDays.listRange('0000-01-01', '9999-12-31');
    const sum = (key) => allDays.reduce((total, row) => total + row[key], 0);
    const focus = focusComponent(Object.fromEntries(COMPONENT_IDS.map((id) => [id, { scale: stats[id].estimatedScale }])));
    const candidates = types.filter((t) => t.component === focus && t.count > 0).sort((a, b) => a.accuracy - b.accuracy);
    let weakest = null;
    if (candidates.length) {
      const recent = attempts.recentTypeAccuracy(candidates[0].type, 20);
      weakest = { component: focus, type: candidates[0].type, recentAccuracy: accuracy(recent.score, recent.maxScore), recentCount: recent.count };
    }
    return {
      windowDays: days ?? null,
      components,
      types,
      totals: {
        firstAttempts: attempts.countFirstAttempts(),
        reviewAnswers: sum('reviewCount'),
        tasksCompleted: sum('tasksCompleted'),
        writingSubmitted: writing.countSubmitted(),
        speakingAssessed: speaking.listFirstAssessments().length,
        vocabReviews: srs.countReviews({ kind: 'vocab' }),
        mocksCompleted: exams.countCompleted(),
      },
      weakest,
      mocks: mockResults(),
    };
  }

  function history(days) {
    const today = clock.today();
    const from = addDays(today, -(days - 1));
    const rows = new Map(studyDays.listRange(from, today).map((row) => [row.day, row]));
    return {
      days: Array.from({ length: days }, (_, i) => {
        const date = addDays(from, i);
        const row = rows.get(date);
        return {
          date,
          xp: row?.xp ?? 0,
          firstScore: row?.firstScore ?? 0,
          firstMax: row?.firstMax ?? 0,
          accuracy: row ? accuracy(row.firstScore, row.firstMax) : 0,
          reviews: row?.reviewCount ?? 0,
          goalMet: row?.goalMet ?? false,
          studied: Boolean(row && (row.xp > 0 || row.legacy)),
          minutes: row?.minutes ?? 0,
        };
      }),
    };
  }

  // ---------------------------------------------------------------- R9: components over time, answer strip, readiness

  const WEEK_LIMIT = 52;
  const MIN_ALL_WEEKS = 5;
  const clampInt = (value, min, max) => Math.min(max, Math.max(min, value));
  const round4 = (value) => Math.round(value * 10_000) / 10_000;

  /** Mondays, ascending, of the weeks a window of `days` days (or the whole history) shows. */
  function seriesWeeks(days) {
    const current = mondayOf(clock.today());
    let count;
    if (days) {
      count = Math.min(WEEK_LIMIT, Math.ceil(days / 7));
    } else {
      const firsts = [
        attempts.firstAttemptsByWeek().map((r) => r.weekStart),
        writing.listFirstSubmissions().map((s) => mondayOf(s.submittedDay)),
        speaking.listFirstAssessments().map((a) => mondayOf(a.dayKey)),
      ].flat().sort();
      const weeksBack = firsts.length ? Math.round((Date.parse(current) - Date.parse(firsts[0])) / (7 * 86_400_000)) + 1 : 0;
      count = clampInt(weeksBack, MIN_ALL_WEEKS, WEEK_LIMIT);
    }
    return Array.from({ length: count }, (_, i) => addDays(current, -7 * (count - 1 - i)));
  }

  /** Weekly accuracy per component (Monday to Sunday weeks, first attempts only). */
  function componentSeries(days) {
    const weeks = seriesWeeks(days);
    const sinceDay = weeks[0];
    const byKey = new Map();
    const slot = (component, week) => {
      const key = `${component}|${week}`;
      if (!byKey.has(key)) byKey.set(key, { sum: 0, max: 0, count: 0 });
      return byKey.get(key);
    };
    for (const row of attempts.firstAttemptsByWeek({ sinceDay })) {
      const cell = slot(row.component, row.weekStart);
      cell.sum += row.score;
      cell.max += row.maxScore;
      cell.count += row.count;
    }
    for (const sub of writing.listFirstSubmissions({ sinceDay }).filter((s) => s.selfTotal !== null)) {
      const cell = slot('writing', mondayOf(sub.submittedDay));
      cell.sum += sub.selfTotal / 20;
      cell.max += 1;
      cell.count += 1;
    }
    for (const assessment of speaking.listFirstAssessments({ sinceDay })) {
      const cell = slot('speaking', mondayOf(assessment.dayKey));
      cell.sum += assessment.rawTotal / 60;
      cell.max += 1;
      cell.count += 1;
    }
    return {
      windowDays: days ?? null,
      weeks,
      series: COMPONENT_IDS.map((id) => ({
        component: id,
        labelEs: COMPONENT_LABELS[id],
        points: weeks.map((week) => {
          const cell = byKey.get(`${id}|${week}`);
          return { week, accuracy: cell && cell.max > 0 ? round4(cell.sum / cell.max) : null, count: cell?.count ?? 0 };
        }),
      })),
    };
  }

  /** One mark per first attempt of the objective components, oldest first. */
  function answerStrip({ component, days, limit = 600 } = {}) {
    const sinceDay = sinceDayFor(days);
    const components = component ? [component] : OBJECTIVE_COMPONENTS;
    const perComponent = component ? limit : Math.ceil(limit / OBJECTIVE_COMPONENTS.length);
    const rows = components.flatMap((id) => attempts.listFirstAttempts({ component: id, sinceDay, limit: perComponent }));
    rows.sort((a, b) => a.answeredAt - b.answeredAt || a.attemptId - b.attemptId);
    return {
      items: rows.map((r) => ({
        attemptId: r.attemptId, questionId: r.questionId, taskId: r.taskId, taskTitle: r.taskTitle ?? null, n: r.n,
        component: r.component, isCorrect: r.isCorrect, partial: r.partial, answeredAt: r.answeredAt,
      })),
    };
  }

  /** Scale per component for the last 30 days and for days 31 to 60 (the previous window is "since 60" minus "since 30"). */
  function practiceWindows() {
    const today = clock.today();
    const since30 = addDays(today, -29);
    const since60 = addDays(today, -59);
    const sums = (sinceDay) => new Map(attempts.aggregateFirstAttempts({ by: 'component', sinceDay }).map((row) => [row.key, row]));
    const all60 = sums(since60);
    const all30 = sums(since30);
    const writing60 = writing.listFirstSubmissions({ sinceDay: since60 }).filter((s) => s.selfTotal !== null);
    const speaking60 = speaking.listFirstAssessments({ sinceDay: since60 });

    const scalesOf = (objective, writingTotals, speakingTotals) => {
      const out = {};
      for (const id of OBJECTIVE_COMPONENTS) {
        const row = objective.get(id);
        out[id] = { scale: row ? estimatedScale(id, accuracy(row.score, row.maxScore), row.count) : null };
      }
      out.writing = { scale: estimatedScale('writing', criterionAccuracy(writingTotals, 20), writingTotals.length) };
      out.speaking = { scale: estimatedScale('speaking', criterionAccuracy(speakingTotals, 60), speakingTotals.length) };
      return out;
    };
    const diff = new Map();
    for (const id of OBJECTIVE_COMPONENTS) {
      const a = all60.get(id);
      const b = all30.get(id);
      if (a) diff.set(id, { score: a.score - (b?.score ?? 0), maxScore: a.maxScore - (b?.maxScore ?? 0), count: a.count - (b?.count ?? 0) });
    }
    const within = (list, dayKey, from, to) => list.filter((x) => x[dayKey] >= from && x[dayKey] <= to);
    const beforeCurrent = addDays(since30, -1);
    return {
      current: scalesOf(all30,
        within(writing60, 'submittedDay', since30, today).map((s) => s.selfTotal),
        within(speaking60, 'dayKey', since30, today).map((a) => a.rawTotal)),
      previous: scalesOf(diff,
        within(writing60, 'submittedDay', since60, beforeCurrent).map((s) => s.selfTotal),
        within(speaking60, 'dayKey', since60, beforeCurrent).map((a) => a.rawTotal)),
    };
  }

  /** "¿Llegas al B2?": estimate, trend, projection and status against the target scale. */
  function readiness() {
    const { current, previous } = practiceWindows();
    const profileRow = profile.get();
    return computeReadiness({
      today: clock.today(),
      target: profileRow.targetScale,
      examDate: profileRow.examDate,
      practice: current,
      practicePrev: previous,
      mocks: mockResults().filter((m) => m.finishedAt !== null).map((m) => ({
        day: localDayOf(m.finishedAt),
        overall: m.overall,
        partialScale: m.partialScale,
        componentCount: Object.keys(m.components).length,
      })),
    });
  }

  return { summary, history, componentEstimates, componentSeries, answerStrip, readiness };
}
