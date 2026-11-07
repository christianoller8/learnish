// ExamService: mock exam sessions, timers, paper submission and scoring (ARCHITECTURE §6.10, §7.10).
import { blankResponse } from '../domain/attempt-rules.js';
import { COMPONENT_IDS, COMPONENT_LABELS, COMPONENT_MAX } from '../domain/components.js';
import { createTimer, heartbeat, isExpired, isRunning, isStale, pause, remainingMs, resume, settleOnLoad, start } from '../domain/exam-timer.js';
import { gradeAnswer } from '../domain/grading.js';
import { gradeOf, overallScale, rawToScale } from '../domain/scoring.js';
import { mockPaperMinutes } from '../domain/week.js';
import { idempotencyKey, xpFor } from '../domain/xp.js';
import { recordAnswer } from './attempt-recorder.js';
import { conflict, invalid, notFound } from './common.js';

export const PAPERS = ['rue', 'writing', 'listening', 'speaking'];
const MIN = 60_000;

/** Adds several Rewards together: sums XP, joins lists and keeps the last state. */
export function mergeRewards(list) {
  const last = list.at(-1);
  return {
    ...last,
    xpGained: list.reduce((total, r) => total + r.xpGained, 0),
    items: list.flatMap((r) => r.items),
    badgesUnlocked: list.flatMap((r) => r.badgesUnlocked),
    sticker: list.find((r) => r.sticker)?.sticker ?? null,
    level: { ...last.level, leveledUp: list.some((r) => r.level.leveledUp), previousLevel: list[0].level.previousLevel },
    streak: { ...last.streak, extendedToday: list.some((r) => r.streak.extendedToday) },
    dailyGoal: { ...last.dailyGoal, justMet: list.some((r) => r.dailyGoal.justMet) },
  };
}

export function createExamService({ adapters, clock, gamification, writingService }) {
  const { uow, content, exams, attempts, writing, speaking, profile } = adapters;

  const whenNow = () => ({ now: clock.now(), day: clock.today(), examDate: profile.get().examDate });
  const examConfig = (examId) => content.getExam(examId).payload.papers;
  const paperConfig = (session, paper) => examConfig(session.examId).find((p) => p.paper === paper);
  const taskIdsOf = (cfg) => (cfg.paper === 'writing' ? [cfg.part1, ...cfg.part2Options] : cfg.tasks);

  const getSessionRow = (id) => {
    const row = exams.getSession(id);
    if (!row) throw notFound('No existe esa sesión de simulacro.');
    return row;
  };

  function setPaper(session, paper, patch) {
    const papers = { ...session.papers, [paper]: { ...session.papers[paper], ...patch } };
    session.papers = papers;
    return exams.updateSession(session.id, { papers });
  }

  // ---------------------------------------------------------------- scoring

  const componentScore = (component, raw, max) => ({ raw, max, scale: rawToScale(component, max > 0 ? (raw * COMPONENT_MAX[component]) / max : 0) });

  function refreshPending(sessionId) {
    const session = getSessionRow(sessionId);
    const results = exams.listPaperResults(sessionId);
    for (const result of results.filter((r) => r.status === 'awaiting_self_assessment')) {
      if (result.paper === 'writing') {
        const subs = writing.listByExamSession(sessionId).filter((s) => s.status === 'submitted');
        if (subs.length > 0 && subs.every((s) => s.selfTotal !== null)) {
          const raw = subs.reduce((t, s) => t + s.selfTotal, 0);
          const cfg = paperConfig(session, 'writing');
          const order = [cfg.part1, ...cfg.part2Options];
          exams.savePaperResult({
            ...result,
            status: 'scored',
            components: { writing: componentScore('writing', raw, 40) },
            breakdown: subs.map((s) => ({ part: order.indexOf(s.taskId) === 0 ? 1 : 2, type: order.indexOf(s.taskId) === 0 ? 'writing.p1' : 'writing.p2', score: s.selfTotal, max: 20 })),
          });
        }
      } else if (result.paper === 'speaking') {
        const [assessment] = speaking.listAssessments({ examSessionId: sessionId });
        if (assessment) {
          exams.savePaperResult({
            ...result,
            status: 'scored',
            components: { speaking: componentScore('speaking', assessment.rawTotal, 60) },
            breakdown: [{ part: 0, type: 'speaking', score: assessment.rawTotal, max: 60 }],
          });
        }
      }
    }
    return updateOverall(sessionId);
  }

  function overallOf(sessionId) {
    const scales = {};
    for (const result of exams.listPaperResults(sessionId)) {
      for (const [id, value] of Object.entries(result.components)) scales[id] = value.scale;
    }
    const { overall, partialScale, partial } = overallScale(scales);
    return { scale: overall, partialScale, partial, ...gradeOf(overall) };
  }

  function updateOverall(sessionId) {
    const session = getSessionRow(sessionId);
    if (session.status !== 'completed') return session;
    const { scale, grade } = overallOf(sessionId);
    if (scale !== session.overallScale || grade !== session.grade) return exams.updateSession(sessionId, { overallScale: scale, grade });
    return session;
  }

  // ---------------------------------------------------------------- views

  function view(sessionId, { withAnswers = true } = {}) {
    const session = getSessionRow(sessionId);
    const now = clock.now();
    const results = new Map(exams.listPaperResults(sessionId).map((r) => [r.paper, r]));
    const papers = PAPERS.map((paper) => {
      const state = session.papers[paper];
      const result = results.get(paper);
      return {
        paper,
        status: state.status,
        minutes: state.minutes,
        timer: { remainingMs: remainingMs(state.timer, now), running: isRunning(state.timer), endsAt: state.timer.endsAt },
        ...(paper === 'writing' ? { part2TaskId: state.part2TaskId ?? null } : {}),
        result: result ? { status: result.status, components: result.components, breakdown: result.breakdown } : null,
      };
    });
    const overall = overallOf(sessionId);
    const out = {
      id: session.id,
      examId: session.examId,
      status: session.status,
      allowPause: session.allowPause,
      startedAt: session.startedAt,
      finishedAt: session.finishedAt,
      currentPaper: session.currentPaper,
      papers,
      overall: { scale: overall.scale, grade: overall.grade, cefr: overall.cefr, partialScale: overall.partialScale, partial: overall.partial },
    };
    return withAnswers ? { ...out, answers: exams.getAnswers(sessionId) } : out;
  }

  // ---------------------------------------------------------------- submission

  function submitObjectivePaper(session, paper, when) {
    const cfg = paperConfig(session, paper);
    const stored = exams.getAnswers(session.id);
    const items = [];
    const attemptSessionIds = [];
    const totals = {};
    const breakdown = [];
    let firstScore = 0;
    let firstMax = 0;
    let reviews = 0;
    for (const taskId of taskIdsOf(cfg)) {
      const task = content.getTask(taskId);
      const sessionId = attempts.createSession({ taskId, mode: 'mock', examSessionId: session.id, questionCount: task.questionIds.length, startedAt: when.now });
      attemptSessionIds.push(sessionId);
      let score = 0;
      let max = 0;
      for (const question of content.listQuestions(taskId)) {
        const response = stored[question.id] ?? blankResponse(question.format);
        const recorded = recordAnswer(adapters, when, { sessionId, mode: 'mock', task, question, response });
        // A question left blank is still recorded (it is a first attempt that failed) but pays nothing.
        const unanswered = stored[question.id] === undefined || recorded.grade.reason === 'blank';
        items.push(unanswered ? { ...recorded.item, amount: 0 } : recorded.item);
        score += recorded.grade.score;
        max += recorded.grade.maxScore;
        const bucket = (totals[question.component] ??= { raw: 0, max: 0 });
        bucket.raw += recorded.grade.score;
        bucket.max += recorded.grade.maxScore;
        if (recorded.isFirst) {
          firstScore += recorded.grade.score;
          firstMax += recorded.grade.maxScore;
        } else reviews += 1;
      }
      attempts.finishSession(sessionId, { finishedAt: when.now, score, maxScore: max, answeredCount: task.questionIds.length });
      breakdown.push({ part: task.part, type: task.type, score, max });
    }
    const components = Object.fromEntries(Object.entries(totals).map(([id, t]) => [id, componentScore(id, t.raw, t.max)]));
    return { items, attemptSessionIds, components, breakdown, status: 'scored', counters: { firstScore, firstMax, reviews } };
  }

  function submitWritingPaper(session) {
    const cfg = paperConfig(session, 'writing');
    const chosen = session.papers.writing.part2TaskId;
    const rewards = [];
    for (const taskId of [cfg.part1, chosen]) {
      if (!taskId) continue;
      const draft = writing.findDraft(taskId, session.id) ?? writingService.createSubmission({ taskId, examSessionId: session.id }).submission;
      if (draft.status === 'submitted') continue;
      rewards.push(writingService.submit(draft.id, { allowEmpty: true }).rewards);
    }
    return { rewards, components: {}, breakdown: [], status: 'awaiting_self_assessment', items: [], attemptSessionIds: [], counters: {} };
  }

  function submitPaperInternal(sessionId, paper) {
    const session = getSessionRow(sessionId);
    const state = session.papers[paper];
    const when = whenNow();
    const timer = state.timer;
    const left = isRunning(timer) ? Math.max(0, timer.endsAt - when.now) : timer.remainingMs;

    const outcome = paper === 'writing' ? submitWritingPaper(session) : paper === 'speaking'
      ? { components: {}, breakdown: [], status: 'awaiting_self_assessment', items: [], attemptSessionIds: [], counters: {}, rewards: [] }
      : submitObjectivePaper(session, paper, when);

    const firstSession = exams.listSessions({ examId: session.examId }).every((s) => s.id >= session.id);
    const items = [...outcome.items, { ...xpFor('mock_paper', { firstSession }), refType: 'exam_session', refId: `${sessionId}:${paper}`, idempotencyKey: idempotencyKey('mock_paper', sessionId, paper) }];
    const updated = setPaper(session, paper, { status: 'submitted', timer: { remainingMs: left, endsAt: null, lastTickAt: timer.lastTickAt }, attemptSessionIds: outcome.attemptSessionIds });
    exams.savePaperResult({ sessionId, paper, status: outcome.status, components: outcome.components, breakdown: outcome.breakdown, completedAt: when.now });

    const allDone = PAPERS.every((p) => updated.papers[p].status === 'submitted');
    const ctx = { ...when, minutes: mockPaperMinutes(state.minutes, left), ...outcome.counters };
    if (allDone) {
      const alreadyCompleted = exams.listSessions({ examId: session.examId, status: 'completed' }).length > 0;
      exams.updateSession(sessionId, { status: 'completed', finishedAt: when.now, currentPaper: null });
      if (!alreadyCompleted) {
        items.push({ ...xpFor('mock_complete'), refType: 'exam', refId: session.examId, idempotencyKey: idempotencyKey('mock_complete', session.examId) });
        ctx.firstCompletion = { taskId: session.examId, score: null, maxScore: null };
      }
    } else {
      exams.updateSession(sessionId, { currentPaper: PAPERS.find((p) => updated.papers[p].status !== 'submitted') });
    }
    const rewards = gamification.apply(ctx, items);
    refreshPending(sessionId);
    return { paperResult: exams.listPaperResults(sessionId).find((r) => r.paper === paper), rewards: mergeRewards([...(outcome.rewards ?? []), rewards]) };
  }

  // ---------------------------------------------------------------- use cases

  function create({ examId, allowPause }) {
    if (!content.getExam(examId)) throw notFound('No existe ese simulacro.');
    const running = exams.findInProgress(examId);
    if (running) return { session: view(running.id), resumed: true };
    const papers = Object.fromEntries(examConfig(examId).map((cfg) => [cfg.paper, { status: 'pending', minutes: cfg.minutes, timer: createTimer(cfg.minutes * MIN), attemptSessionIds: [] }]));
    const row = exams.createSession({ examId, allowPause: Boolean(allowPause), currentPaper: PAPERS[0], papers, startedAt: clock.now() });
    return { session: view(row.id), resumed: false };
  }

  function list(query) {
    return { items: exams.listSessions(query).map((s) => view(s.id, { withAnswers: false })) };
  }

  /**
   * Reads a session. A running paper whose last heartbeat is stale comes back paused, charged only
   * up to that heartbeat (settleOnLoad); a paper whose time had run out is submitted. A read while
   * heartbeats are fresh never touches the timer.
   */
  function get(id) {
    return uow.transaction(() => {
      const session = getSessionRow(id);
      if (session.status === 'in_progress') {
        for (const paper of PAPERS) {
          const state = getSessionRow(id).papers[paper];
          if (state.status !== 'in_progress') continue;
          // A live page keeps heartbeating: only settle when it went quiet or the time is up.
          if (isRunning(state.timer) && !isStale(state.timer, clock.now()) && !isExpired(state.timer, clock.now())) continue;
          const settled = settleOnLoad(state.timer);
          if (settled.remainingMs === 0) {
            submitPaperInternal(id, paper);
          } else if (isRunning(state.timer)) {
            setPaper(getSessionRow(id), paper, { timer: settled });
          }
        }
      }
      refreshPending(id);
      return { session: view(id) };
    });
  }

  function startPaper(id, paper, { part2TaskId } = {}) {
    return uow.transaction(() => {
      const session = getSessionRow(id);
      if (session.status !== 'in_progress') throw conflict('Este simulacro ya no está en curso.');
      const state = session.papers[paper];
      if (state.status === 'submitted') throw conflict('Este paper ya está entregado.');
      const previous = PAPERS.slice(0, PAPERS.indexOf(paper));
      if (previous.some((p) => session.papers[p].status !== 'submitted')) throw conflict('Entrega primero el paper anterior.');
      const now = clock.now();
      if (state.status === 'pending') {
        const cfg = paperConfig(session, paper);
        if (paper === 'writing') {
          if (!part2TaskId || !cfg.part2Options.includes(part2TaskId)) throw invalid('Elige una de las opciones de la parte 2.');
          for (const taskId of [cfg.part1, part2TaskId]) writingService.createSubmission({ taskId, examSessionId: id });
        }
        setPaper(session, paper, { status: 'in_progress', timer: start(state.timer, now), ...(paper === 'writing' ? { part2TaskId } : {}) });
        exams.updateSession(id, { currentPaper: paper });
      } else if (!isRunning(state.timer)) {
        setPaper(session, paper, { timer: resume(state.timer, now) });
      }
      return { session: view(id) };
    });
  }

  function saveAnswers(id, answers) {
    return uow.transaction(() => {
      const session = getSessionRow(id);
      if (session.status !== 'in_progress') throw conflict('Este simulacro ya no está en curso.');
      const paper = PAPERS.find((p) => session.papers[p].status === 'in_progress');
      if (!paper || !['rue', 'listening'].includes(paper)) throw conflict('No hay un paper con respuestas abierto.');
      const allowed = new Set(taskIdsOf(paperConfig(session, paper)));
      for (const { questionId } of answers) {
        const question = content.getQuestion(questionId);
        if (!question || !allowed.has(question.taskId)) throw conflict('Esa pregunta no es del paper en curso.');
      }
      return { saved: exams.upsertAnswers(id, answers, clock.now()) };
    });
  }

  function timer(id, action) {
    return uow.transaction(() => {
      const session = getSessionRow(id);
      if (session.status !== 'in_progress') throw conflict('Este simulacro ya no está en curso.');
      const paper = PAPERS.find((p) => session.papers[p].status === 'in_progress');
      if (!paper) throw conflict('No hay ningún paper en curso.');
      if ((action === 'pause' || action === 'resume') && !session.allowPause) throw conflict('Este simulacro está en modo examen: no se puede pausar.');
      const now = clock.now();
      const state = session.papers[paper];
      // settle: a freshly mounted runner pauses a still-running paper, charged only up to its last heartbeat. It never submits.
      const next = action === 'heartbeat' ? heartbeat(state.timer, now) : action === 'settle' ? settleOnLoad(state.timer) : action === 'pause' ? pause(state.timer, now) : resume(state.timer, now);
      setPaper(session, paper, { timer: next });
      return { timer: { remainingMs: remainingMs(next, now), running: isRunning(next), endsAt: next.endsAt } };
    });
  }

  function submitPaper(id, paper) {
    return uow.transaction(() => {
      const session = getSessionRow(id);
      if (session.status !== 'in_progress') throw conflict('Este simulacro ya no está en curso.');
      if (session.papers[paper].status !== 'in_progress') throw conflict('Este paper no está en curso.');
      const { paperResult, rewards } = submitPaperInternal(id, paper);
      return { session: view(id), paperResult, rewards };
    });
  }

  function abandon(id) {
    return uow.transaction(() => {
      const session = getSessionRow(id);
      if (session.status !== 'in_progress') throw conflict('Este simulacro ya no está en curso.');
      exams.updateSession(id, { status: 'abandoned', finishedAt: clock.now(), currentPaper: null });
      return { session: view(id) };
    });
  }

  function report(id) {
    return uow.transaction(() => {
      getSessionRow(id);
      refreshPending(id);
      const session = getSessionRow(id);
      const results = exams.listPaperResults(id);
      const components = [];
      for (const componentId of COMPONENT_IDS) {
        const found = results.map((r) => r.components[componentId]).find(Boolean);
        if (found) components.push({ id: componentId, raw: found.raw, max: found.max, scale: found.scale, label: COMPONENT_LABELS[componentId] });
      }
      const parts = results.flatMap((r) => r.breakdown.map((b) => ({ paper: r.paper, ...b })));
      const wrong = [];
      for (const paper of PAPERS) {
        for (const sessionId of session.papers[paper].attemptSessionIds ?? []) {
          for (const attempt of attempts.listSessionAttempts(sessionId)) {
            if (attempt.score >= attempt.maxScore) continue;
            const question = content.getQuestion(attempt.questionId);
            if (!question) continue;
            const grade = gradeAnswer(question, attempt.response);
            // `attemptId` lets the client ask for an explanation (R10); `evidence` only exists here, once the paper is handed in (R8).
            wrong.push({
              attemptId: attempt.id,
              questionId: question.id,
              taskId: question.taskId,
              n: question.n,
              response: attempt.response,
              correctAnswer: grade.correctAnswer,
              explanationEs: question.explanationEs,
              ...(grade.evidence ? { evidence: grade.evidence } : {}),
            });
          }
        }
      }
      const overall = overallOf(id);
      return {
        session: view(id),
        components,
        overall: { scale: overall.scale, grade: overall.grade, cefr: overall.cefr, partialScale: overall.partialScale, partial: overall.partial },
        parts,
        wrong,
      };
    });
  }

  /** Exams for the catalogue: composition plus the state of the user. */
  function listExams() {
    return {
      items: content.listExams().map((exam) => {
        const sessions = exams.listSessions({ examId: exam.id });
        const best = sessions.filter((s) => s.overallScale !== null).map((s) => s.overallScale);
        return {
          id: exam.id,
          title: exam.title,
          papers: exam.payload.papers.map((p) => ({ paper: p.paper, minutes: p.minutes })),
          inProgressSessionId: sessions.find((s) => s.status === 'in_progress')?.id ?? null,
          completedCount: sessions.filter((s) => s.status === 'completed').length,
          bestOverall: best.length ? Math.max(...best) : null,
        };
      }),
    };
  }

  function getExam(id) {
    const exam = content.getExam(id);
    if (!exam) throw notFound('No existe ese simulacro.');
    return { exam: { id: exam.id, title: exam.title, ...exam.payload } };
  }

  return { create, list, get, startPaper, saveAnswers, timer, submitPaper, abandon, report, listExams, getExam, refreshPending };
}
