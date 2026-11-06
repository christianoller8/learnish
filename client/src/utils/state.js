import { EXAMS, SECTIONS } from '../data/content.js';

export const STORAGE_KEY = 'b2prep_state_v2';
const LEGACY_STORAGE_KEYS = ['b2prep_state_v1']; // v1 shipped fake stats; dropped, never migrated.
const HISTORY_MAX_DAYS = 60;

export function pad2(n) {
  return n < 10 ? '0' + n : '' + n;
}

/* ---- dates (local calendar day, YYYY-MM-DD) ---- */

export function dateKey(d = new Date()) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function dayNumber(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

export function daysBetween(fromKey, toKey) {
  return dayNumber(toKey) - dayNumber(fromKey);
}

/* ---- streak ---- */

// Registers "studied today": +1 once per calendar day, back to 1 after a gap of more than one day.
export function registerStudy(s, now = new Date()) {
  const today = dateKey(now);
  if (s.lastStudyDate === today) return s;
  const consecutive = s.lastStudyDate && daysBetween(s.lastStudyDate, today) === 1;
  return { ...s, streak: consecutive ? s.streak + 1 : 1, lastStudyDate: today };
}

// Streak to display: it is already broken if neither today nor yesterday was studied.
export function currentStreak(s, now = new Date()) {
  if (!s.lastStudyDate) return 0;
  return daysBetween(s.lastStudyDate, dateKey(now)) <= 1 ? s.streak : 0;
}

/* ---- results & history ---- */

// Adds graded items to a skill, to today's history point, and counts as studying today.
export function addResult(s, skillKey, correct, total, now = new Date()) {
  if (total <= 0) return s;
  const cur = s.stats[skillKey] || { correct: 0, total: 0 };
  const stats = { ...s.stats, [skillKey]: { correct: cur.correct + correct, total: cur.total + total } };
  const today = dateKey(now);
  const history = s.history.slice();
  const last = history[history.length - 1];
  if (last && last.date === today) {
    history[history.length - 1] = { date: today, correct: last.correct + correct, total: last.total + total };
  } else {
    history.push({ date: today, correct, total });
  }
  return registerStudy({ ...s, stats, history: history.slice(-HISTORY_MAX_DAYS) }, now);
}

// Chart points: real accuracy % per day with data.
export function historyPoints(history) {
  return (history || [])
    .filter(h => h.total > 0)
    .map(h => ({ date: h.date, pct: Math.round((h.correct / h.total) * 100), total: h.total }));
}

/* ---- simulacro timer (timestamp based) ---- */

export function remainingSeconds(sim, now = Date.now()) {
  if (!sim.running || !sim.endsAt) return Math.max(0, sim.secondsLeft || 0);
  return Math.max(0, Math.ceil((sim.endsAt - now) / 1000));
}

const idleSimulacro = (examStatus) => ({
  activeExamId: null, sectionIndex: 0, secondsLeft: 0, running: false, endsAt: null, lastTickAt: null, examStatus,
});

// Moves to the next section (or finishes the exam). `startAt` is when the next section starts.
export function advanceSection(s, startAt = Date.now()) {
  const exam = EXAMS.find(e => e.id === s.simulacro.activeExamId);
  const nextIndex = s.simulacro.sectionIndex + 1;
  if (!exam || nextIndex >= exam.sections.length) {
    const examStatus = exam
      ? { ...s.simulacro.examStatus, [exam.id]: 'completed' }
      : s.simulacro.examStatus;
    // Exams have no graded questions yet, so no accuracy point is recorded; finishing one counts as studying.
    return registerStudy({ ...s, simulacro: idleSimulacro(examStatus) }, new Date(startAt));
  }
  return {
    ...s,
    simulacro: {
      ...s.simulacro, sectionIndex: nextIndex, running: true,
      secondsLeft: exam.sections[nextIndex].minutes * 60,
      endsAt: startAt + exam.sections[nextIndex].minutes * 60000, lastTickAt: startAt,
    },
  };
}

// Called on every tick: heartbeat, and advance sections whose time already ran out (even if the tab slept).
export function settleTimer(s, now = Date.now()) {
  if (!s.simulacro.running || !s.simulacro.endsAt) return s;
  let next = { ...s, simulacro: { ...s.simulacro, lastTickAt: now } };
  for (let i = 0; i < 10 && next.simulacro.running && next.simulacro.endsAt <= now; i++) {
    next = advanceSection(next, next.simulacro.endsAt);
  }
  if (next.simulacro.running) next = { ...next, simulacro: { ...next.simulacro, lastTickAt: now } };
  return next;
}

export function pauseTimer(s, now = Date.now()) {
  if (!s.simulacro.running) return s;
  return { ...s, simulacro: { ...s.simulacro, running: false, secondsLeft: remainingSeconds(s.simulacro, now), endsAt: null } };
}

export function resumeTimer(s, now = Date.now()) {
  if (s.simulacro.running || !s.simulacro.activeExamId) return s;
  return { ...s, simulacro: { ...s.simulacro, running: true, endsAt: now + s.simulacro.secondsLeft * 1000, lastTickAt: now } };
}

export function startExamState(s, exam, now = Date.now()) {
  const secs = exam.sections[0].minutes * 60;
  return {
    ...s,
    simulacro: {
      ...s.simulacro, activeExamId: exam.id, sectionIndex: 0, secondsLeft: secs, running: true,
      endsAt: now + secs * 1000, lastTickAt: now,
      examStatus: { ...s.simulacro.examStatus, [exam.id]: 'in_progress' },
    },
  };
}

export function abortExamState(s) {
  return { ...s, simulacro: idleSimulacro(s.simulacro.examStatus) };
}

/* ---- default state & persistence ---- */

export function defaultState() {
  return {
    activeSection: SECTIONS.DASHBOARD,
    stats: {
      reading: { correct: 0, total: 0 },
      writing: { correct: 0, total: 0 },
      listening: { correct: 0, total: 0 },
      speaking: { correct: 0, total: 0 },
    },
    streak: 0,
    examDate: null, // 'YYYY-MM-DD' chosen by the user; null until set
    lastStudyDate: null, // 'YYYY-MM-DD' (local)
    todayTasks: [
      { id: 1, label: 'Completa 5 preguntas de Multiple Choice Cloze', done: false },
      { id: 2, label: 'Repasa la ficha de Reported Speech', done: false },
      { id: 3, label: 'Escribe un Writing de práctica (140-190 palabras)', done: false },
      { id: 4, label: 'Escucha 10 minutos de listening en inglés', done: false },
    ],
    theoryOpenId: null,
    practice: {
      currentType: null,
      mcqAnswers: {},
      mcqCounted: {}, // question keys already counted in stats (first attempt only)
      typedAnswers: {},
      typedChecked: {},
      writingText: '',
      writingSavedAt: 0,
      writingSavedText: '',
      writingCounted: [], // hashes of saved texts already counted
    },
    simulacro: idleSimulacro({}),
    history: [], // [{ date: 'YYYY-MM-DD', correct, total }] one entry per day with graded answers
  };
}

export function loadInitialState() {
  const base = defaultState();
  try {
    LEGACY_STORAGE_KEYS.forEach(k => localStorage.removeItem(k));
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      const sim = { ...base.simulacro, ...(saved.simulacro || {}) };
      // Always come back paused. Keep the time left as of the last heartbeat (no penalty for being closed).
      if (sim.running && sim.endsAt) {
        sim.secondsLeft = Math.max(0, Math.ceil((sim.endsAt - (sim.lastTickAt || Date.now())) / 1000));
      }
      sim.running = false;
      sim.endsAt = null;
      const validSection = Object.values(SECTIONS).includes(saved.activeSection);
      return {
        ...base,
        ...saved,
        activeSection: validSection ? saved.activeSection : base.activeSection,
        stats: { ...base.stats, ...(saved.stats || {}) },
        history: Array.isArray(saved.history) ? saved.history.filter(h => h && typeof h.date === 'string') : [],
        simulacro: sim,
        practice: { ...base.practice, ...(saved.practice || {}) },
      };
    }
  } catch (e) {}
  return base;
}
