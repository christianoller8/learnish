// ProgressService: summary by the five components, by type, and daily history (ARCHITECTURE §6.1, §7.6).
import { accuracy, criterionAccuracy } from '../domain/attempt-rules.js';
import { COMPONENT_IDS, COMPONENT_LABELS, componentOfType, typeNameEs } from '../domain/components.js';
import { addDays } from '../domain/dates.js';
import { focusComponent } from '../domain/plan.js';
import { estimatedScale } from '../domain/scoring.js';

const OBJECTIVE_COMPONENTS = ['reading', 'use-of-english', 'listening'];

const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

export function createProgressService({ adapters, clock }) {
  const { attempts, studyDays, writing, speaking, srs, exams, content } = adapters;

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

  return { summary, history, componentEstimates };
}
