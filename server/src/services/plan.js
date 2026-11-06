// PlanService: "Qué toca hoy" (ARCHITECTURE §6.9). Generated once a day, stored without progress.
import { addDays } from '../domain/dates.js';
import { buildDailyPlan } from '../domain/plan.js';
import { buildSlots } from '../domain/album.js';

const OBJECTIVE_TYPES = ['rue.p1', 'rue.p2', 'rue.p3', 'rue.p4', 'rue.p5', 'rue.p6', 'rue.p7', 'listening.p1', 'listening.p2', 'listening.p3', 'listening.p4'];
const GENRES = ['essay', 'article', 'email', 'letter', 'report', 'review'];
const PASS_RATIO = 0.8;
const DEFAULT_GUIDE = 'guide-reading-use-of-english';

const localDay = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function createPlanService({ adapters, clock, review, progress, gamification }) {
  const { plans, content, attempts, srs, writing, speaking, exams, theory, profile } = adapters;

  function nextWritingTasks() {
    const tasks = content.listTasks({ pool: 'practice' }).filter((t) => t.type.startsWith('writing.'));
    const result = {};
    for (const genre of GENRES) {
      const ofGenre = tasks.filter((t) => t.publicPayload.genre === genre);
      result[genre] = (ofGenre.find((t) => !writing.hasSubmitted(t.id)) ?? ofGenre[0])?.id ?? null;
    }
    return result;
  }

  function nextSpeakingTasks() {
    const tasks = content.listTasks({ pool: 'practice' }).filter((t) => t.type.startsWith('speaking.'));
    const result = {};
    for (const part of [1, 2, 3, 4]) {
      const ofPart = tasks.filter((t) => t.part === part);
      result[part] = (ofPart.find((t) => !speaking.hasFirstAssessment(t.id)) ?? ofPart[0])?.id ?? null;
    }
    return result;
  }

  function weakTheory(today) {
    const topTags = attempts.topWrongTags({ sinceDay: addDays(today, -14), limit: 8 }).map((t) => t.tag);
    const grammar = content.listTheory().filter((t) => t.kind === 'grammar');
    for (const tag of topTags) {
      const page = grammar.find((g) => (g.payload.tags ?? []).includes(tag));
      if (page) {
        const miniTestId = page.payload.miniTestTaskId;
        const best = miniTestId ? attempts.taskProgress([miniTestId])[0] : null;
        const passed = Boolean(best && best.bestMax && best.bestScore / best.bestMax >= PASS_RATIO);
        return { weakTopicId: page.id, hasMiniTest: Boolean(miniTestId), miniTestPassed: passed };
      }
    }
    return { weakTopicId: null, hasMiniTest: false, miniTestPassed: false };
  }

  function gatherInputs() {
    const today = clock.today();
    const summary = review.summary();
    const profileRow = profile.get();
    const nextTasks = {};
    for (const type of OBJECTIVE_TYPES) {
      const taskId = attempts.nextPracticeTask(type);
      const task = taskId ? content.getTask(taskId) : null;
      nextTasks[type] = task ? { taskId: task.id, questionCount: task.questionIds.length } : null;
    }
    const genreCounts = {};
    for (const first of writing.listFirstSubmissions()) genreCounts[first.genre] = (genreCounts[first.genre] ?? 0) + 1;
    const partCounts = {};
    for (const first of speaking.listFirstAssessments()) {
      const part = first.taskId ? content.getTask(first.taskId)?.part : null;
      if (part) partCounts[part] = (partCounts[part] ?? 0) + 1;
    }
    const examList = content.listExams();
    const completed = exams.firstCompletedByExam().map((e) => e.examId);
    const guides = content.listTheory().filter((t) => t.kind === 'guide');
    return {
      today,
      examDate: profileRow.examDate,
      dailyGoalXp: profileRow.dailyGoalXp,
      errorsDue: summary.errors.due,
      vocabDue: summary.vocab.due,
      vocabNewAvailable: summary.vocab.newAvailable,
      typeStats: attempts.practiceTypeStats(),
      componentEstimates: progress.componentEstimates(),
      writing: { lastSubmittedDay: writing.lastSubmittedDay(), genreCounts },
      speaking: { lastAssessmentDay: speaking.lastAssessmentDay(), partCounts },
      theory: weakTheory(today),
      mocks: {
        completedCount: exams.countCompleted(),
        lastCompletedDay: exams.lastCompletedDay(),
        available: examList.length > 0,
        nextExamId: (examList.find((e) => !completed.includes(e.id)) ?? examList[0])?.id ?? null,
      },
      nextTasks,
      nextWritingTasks: nextWritingTasks(),
      nextSpeakingTasks: nextSpeakingTasks(),
      guideId: guides.find((g) => g.id === DEFAULT_GUIDE)?.id ?? guides[0]?.id ?? DEFAULT_GUIDE,
    };
  }

  /** Progress of an item today. */
  function progressOf(item, today) {
    const ref = item.ref ?? {};
    switch (item.kind) {
      case 'srs-errors': return srs.countReviews({ kind: 'error', day: today });
      case 'srs-vocab': return srs.countReviews({ kind: 'vocab', day: today });
      case 'practice-task': {
        const row = attempts.taskProgress([ref.taskId])[0];
        return row.completedSessions > 0 && row.lastAt !== null && localDay(row.lastAt) === today ? 1 : 0;
      }
      case 'writing-submit': return writing.lastSubmittedDay() === today ? 1 : 0;
      case 'speaking-session': return speaking.lastAssessmentDay() === today ? 1 : 0;
      case 'theory-topic': {
        const page = content.getTheory(ref.topicId);
        const miniTestId = page?.payload.miniTestTaskId;
        if (miniTestId) {
          const row = attempts.taskProgress([miniTestId])[0];
          return row.bestMax && row.bestScore / row.bestMax >= PASS_RATIO && row.lastAt !== null && localDay(row.lastAt) === today ? 1 : 0;
        }
        return theory.listRead().some((r) => r.topicId === ref.topicId && localDay(r.readAt) === today) ? 1 : 0;
      }
      case 'mock-exam':
        return exams.listSessions().some((s) => exams.listPaperResults(s.id).some((r) => localDay(r.completedAt) === today)) ? 1 : 0;
      default:
        return theory.listRead().some((r) => r.topicId === ref.topicId && localDay(r.readAt) === today) ? 1 : 0;
    }
  }

  function view(stored) {
    const today = clock.today();
    const album = gamification.album();
    const stickers = new Map(album.pages.flatMap((p) => p.stickers).map((s) => [s.taskId, s]));
    const slots = new Map(buildSlots(content.listTasks(), content.listExams()).map((s) => [s.taskId, s.number]));
    return {
      date: stored.plan.date,
      phase: stored.plan.phase,
      daysToExam: stored.plan.daysToExam,
      focusComponent: stored.plan.focusComponent,
      generatedAt: stored.generatedAt,
      items: stored.plan.items.map((item) => {
        const progressNow = progressOf(item, today);
        const taskId = item.ref?.taskId ?? null;
        const rest = { ...item };
        delete rest.ref;
        return {
          ...rest,
          progress: progressNow,
          done: progressNow >= item.target,
          albumNumber: taskId ? slots.get(taskId) ?? null : null,
          stickerObtained: taskId ? stickers.get(taskId)?.obtainedAt != null : false,
        };
      }),
    };
  }

  function today() {
    const day = clock.today();
    let stored = plans.get(day);
    if (!stored) {
      stored = { day, generatedAt: clock.now(), plan: buildDailyPlan(gatherInputs()) };
      plans.save(stored);
    }
    return view(stored);
  }

  function regenerate() {
    const day = clock.today();
    const old = plans.get(day);
    const fresh = buildDailyPlan(gatherInputs());
    let items = fresh.items;
    if (old) {
      const done = old.plan.items.filter((item) => progressOf(item, day) >= item.target);
      const doneIds = new Set(done.map((i) => i.id));
      items = [...done, ...fresh.items.filter((i) => !doneIds.has(i.id))].slice(0, 6);
    }
    const stored = { day, generatedAt: clock.now(), plan: { ...fresh, items } };
    plans.save(stored);
    return view(stored);
  }

  return { today, regenerate };
}
