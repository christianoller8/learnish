// Daily plan builder, "Qué toca hoy" (ARCHITECTURE §6.9). Pure.
import { COMPONENT_IDS, componentOfType } from './components.js';
import { daysBetween } from './dates.js';

const MAX_ITEMS = 6;
const GENRE_ORDER = ['essay', 'article', 'email', 'letter', 'report', 'review'];
const TYPE_TITLES = {
  'rue.p1': 'Reading y Use of English, parte 1', 'rue.p2': 'Use of English, parte 2', 'rue.p3': 'Use of English, parte 3',
  'rue.p4': 'Use of English, parte 4', 'rue.p5': 'Reading, parte 5', 'rue.p6': 'Reading, parte 6', 'rue.p7': 'Reading, parte 7',
  'listening.p1': 'Listening, parte 1', 'listening.p2': 'Listening, parte 2', 'listening.p3': 'Listening, parte 3', 'listening.p4': 'Listening, parte 4',
};
const TYPE_MINUTES = { 'rue.p1': 10, 'rue.p2': 10, 'rue.p3': 10, 'rue.p4': 12, 'rue.p5': 15, 'rue.p6': 15, 'rue.p7': 15 };

/** Phase of the preparation from the days left to the exam. */
export function phaseFor(daysToExam) {
  if (daysToExam === null || daysToExam < 0) return 'no-date';
  if (daysToExam === 0) return 'exam-day';
  if (daysToExam <= 14) return 'final';
  if (daysToExam <= 60) return 'consolidation';
  return 'foundation';
}

/** Component with the lowest estimated scale; components without data count as 150. */
export function focusComponent(componentEstimates) {
  let best = COMPONENT_IDS[0];
  let bestScale = Infinity;
  for (const id of COMPONENT_IDS) {
    const scale = componentEstimates[id]?.scale ?? 150;
    if (scale < bestScale) {
      best = id;
      bestScale = scale;
    }
  }
  return best;
}

/** w(t) = 0.6·(1 − acc) + 0.25·unseen/total + 0.15·staleness, ×1.25 for the focus component. */
export function typeWeakness(stat, today, isFocus) {
  const acc = (stat.score + 1) / (stat.maxScore + 2);
  const unseen = stat.totalTasks > 0 ? stat.unseenTasks / stat.totalTasks : 0;
  const staleness = stat.lastDay ? Math.min(1, Math.max(0, daysBetween(stat.lastDay, today)) / 14) : 1;
  const w = 0.6 * (1 - acc) + 0.25 * unseen + 0.15 * staleness;
  return isFocus ? w * 1.25 : w;
}

function item(kind, param, fields) {
  return { id: `${kind}:${param}`, kind, ...fields };
}

function practiceItem(type, next) {
  return item('practice-task', next.taskId, {
    titleEs: `Practica ${TYPE_TITLES[type] ?? type}`,
    subtitleEs: `${next.questionCount} preguntas`,
    route: `/practice/task/${next.taskId}`,
    estMinutes: TYPE_MINUTES[type] ?? 15,
    xpEstimate: 7 * next.questionCount,
    target: 1,
    ref: { taskId: next.taskId, type },
  });
}

function leastPracticed(order, counts, available) {
  let best = null;
  for (const key of order) {
    if (!available[key]) continue;
    const count = counts?.[key] ?? 0;
    if (best === null || count < best.count) best = { key, count };
  }
  return best?.key ?? null;
}

function productionItem(inputs, focus) {
  const { today, writing, speaking } = inputs;
  const writingDue = !writing.lastSubmittedDay || daysBetween(writing.lastSubmittedDay, today) >= 3;
  const speakingDue = !speaking.lastAssessmentDay || daysBetween(speaking.lastAssessmentDay, today) >= 4;
  let choose = null;
  if (writingDue && speakingDue) {
    if (focus === 'writing') choose = 'writing';
    else if (focus === 'speaking') choose = 'speaking';
    else choose = daysBetween('1970-01-01', today) % 2 === 0 ? 'writing' : 'speaking';
  } else if (writingDue) choose = 'writing';
  else if (speakingDue) choose = 'speaking';
  if (choose === 'writing') {
    const genre = leastPracticed(GENRE_ORDER, writing.genreCounts, inputs.nextWritingTasks);
    if (genre) {
      const taskId = inputs.nextWritingTasks[genre];
      return item('writing-submit', taskId, {
        titleEs: 'Escribe un texto de Writing', subtitleEs: `Género: ${genre}`, route: `/writing/task/${taskId}`,
        estMinutes: 40, xpEstimate: 60, target: 1, ref: { taskId, genre },
      });
    }
  }
  if (choose === 'speaking') {
    const part = leastPracticed([1, 2, 3, 4], speaking.partCounts, inputs.nextSpeakingTasks);
    if (part !== null) {
      const taskId = inputs.nextSpeakingTasks[part];
      return item('speaking-session', taskId, {
        titleEs: 'Practica Speaking', subtitleEs: `Parte ${part}`, route: `/speaking/task/${taskId}`,
        estMinutes: 15, xpEstimate: 25, target: 1, ref: { taskId, part },
      });
    }
  }
  return null;
}

function mockWanted(phase, mocks, today) {
  if (!mocks.available) return false;
  const gap = mocks.lastCompletedDay ? daysBetween(mocks.lastCompletedDay, today) : Infinity;
  if (phase === 'consolidation') return gap >= 14;
  if (phase === 'final') return gap >= 7;
  return false;
}

/**
 * @param {object} inputs see ARCHITECTURE §6.9
 * @returns {{ date: string, phase: string, daysToExam: number|null, focusComponent: string, items: object[] }}
 */
export function buildDailyPlan(inputs) {
  const { today, examDate } = inputs;
  const daysToExam = examDate ? daysBetween(today, examDate) : null;
  const phase = phaseFor(daysToExam);
  const focus = focusComponent(inputs.componentEstimates);
  const base = { date: today, phase, daysToExam, focusComponent: focus };

  if (phase === 'exam-day') {
    const guide = inputs.guideId;
    return {
      ...base,
      items: [
        item('guide-review', guide, { titleEs: 'Repasa la guía del examen', subtitleEs: 'Sin estudiar nada nuevo', route: `/theory/${guide}`, estMinutes: 10, xpEstimate: 0, target: 1, ref: { topicId: guide } }),
        item('rest', 'today', { titleEs: 'Descansa y confía en lo que has estudiado', subtitleEs: 'Hoy toca estar tranquilo', route: `/theory/${guide}`, estMinutes: 10, xpEstimate: 0, target: 1, ref: { topicId: guide } }),
      ],
    };
  }

  const items = [];
  if (inputs.errorsDue > 0) {
    const target = Math.min(inputs.errorsDue, 20);
    items.push(item('srs-errors', 'today', { titleEs: 'Repasa tus errores', subtitleEs: `${target} para repasar`, route: '/review/errors/play', estMinutes: 0.75 * target, xpEstimate: 4 * target, target }));
  }
  if (inputs.vocabDue > 0 || inputs.vocabNewAvailable > 0) {
    const target = Math.min(inputs.vocabDue, 30) + Math.min(inputs.vocabNewAvailable, phase === 'foundation' ? 10 : 5);
    items.push(item('srs-vocab', 'today', { titleEs: 'Repasa vocabulario', subtitleEs: `${target} tarjetas`, route: '/flashcards', estMinutes: 0.3 * target, xpEstimate: 2 * target, target }));
  }

  // Practice: weakest types of different components.
  const candidates = inputs.typeStats
    .filter((stat) => inputs.nextTasks[stat.type])
    .map((stat, index) => ({ stat, index, w: typeWeakness(stat, today, componentOfType(stat.type) === focus) }))
    .sort((a, b) => b.w - a.w || a.index - b.index);
  const wanted = phase === 'final' ? 1 : 2;
  const chosen = [];
  for (const candidate of candidates) {
    if (chosen.length >= wanted) break;
    if (chosen.some((c) => componentOfType(c.stat.type) === componentOfType(candidate.stat.type))) continue;
    chosen.push(candidate);
  }
  let practice = chosen.map((c) => practiceItem(c.stat.type, inputs.nextTasks[c.stat.type]));
  let production = productionItem(inputs, focus);

  let theoryItem = null;
  const { theory } = inputs;
  if (theory.weakTopicId && theory.hasMiniTest && !theory.miniTestPassed) {
    theoryItem = item('theory-topic', theory.weakTopicId, { titleEs: 'Repasa esta teoría', subtitleEs: 'Haz el mini-test después', route: `/theory/${theory.weakTopicId}`, estMinutes: 15, xpEstimate: 20, target: 1, ref: { topicId: theory.weakTopicId } });
  }

  let mockItem = null;
  if (mockWanted(phase, inputs.mocks, today)) {
    const id = inputs.mocks.nextExamId;
    mockItem = item('mock-exam', id, { titleEs: 'Haz un simulacro completo', subtitleEs: 'Cuatro papers, en condiciones de examen', route: '/exams', estMinutes: 210, xpEstimate: 600, target: 1, ref: { examId: id } });
    practice = practice.slice(0, 1);
    production = null;
  }

  items.push(...practice);
  if (production) items.push(production);
  if (theoryItem) items.push(theoryItem);
  if (mockItem) items.push(mockItem);

  // Top up with more practice until the estimated XP covers the daily goal.
  const estimated = () => items.reduce((sum, i) => sum + i.xpEstimate, 0);
  const used = new Set(items.filter((i) => i.kind === 'practice-task').map((i) => i.ref.taskId));
  for (const candidate of candidates) {
    if (estimated() >= inputs.dailyGoalXp || items.length >= MAX_ITEMS) break;
    const next = inputs.nextTasks[candidate.stat.type];
    if (used.has(next.taskId)) continue;
    used.add(next.taskId);
    items.splice(items.filter((i) => i.kind === 'srs-errors' || i.kind === 'srs-vocab' || i.kind === 'practice-task').length, 0, practiceItem(candidate.stat.type, next));
  }

  return { ...base, items: items.slice(0, MAX_ITEMS) };
}
