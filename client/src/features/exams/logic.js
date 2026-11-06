import { isAnswered, buildQuestions } from '../practice/answerState.js';
import { plural } from '../../lib/utils/plural.js';

/**
 * Pure logic of the mock exam runner (ARCHITECTURE §6.10, §8.13): paper order, the flat question list with
 * continuous numbering, what is left before handing in, time warnings, answer batching, the Listening audio
 * plan and the scale display helpers.
 */

/** Papers in the fixed exam order. */
export const paperOrder = ['rue', 'writing', 'listening', 'speaking'];

const PAPER_LABELS = { rue: 'Reading and Use of English', writing: 'Writing', listening: 'Listening', speaking: 'Speaking' };
/** @param {string} paper */
export const paperLabel = (paper) => PAPER_LABELS[paper] ?? paper;

/**
 * Task ids of a paper in an exam composition (§5.16). Writing: Part 1 plus the chosen Part 2.
 * @param {any} exam  `GET /api/exams/:id` → `exam`
 * @param {string} paper
 * @param {string|null} [part2TaskId]
 * @returns {string[]}
 */
export function examTasksOf(exam, paper, part2TaskId = null) {
  const cfg = exam?.papers?.find((p) => p.paper === paper);
  if (!cfg) return [];
  if (paper === 'writing') return [cfg.part1, ...(part2TaskId ? [part2TaskId] : [])].filter(Boolean);
  return cfg.tasks ?? [];
}

/**
 * Every question of the given tasks as one list: `display` is the continuous number of the paper (1-52, 1-30),
 * `groupStart` marks the first question of each part (navigator groups).
 * @param {any[]} tasks public tasks
 */
export function flattenQuestions(tasks) {
  const out = [];
  let display = 0;
  tasks.forEach((task, taskIndex) => {
    const questions = buildQuestions(task);
    questions.forEach((q, indexInTask) => {
      display += 1;
      out.push({ ...q, display, taskId: task.id, taskIndex, taskType: task.type, indexInTask, groupStart: indexInTask === 0 });
    });
  });
  return out;
}

/** @param {{ id: string }[]} questions @param {Record<string, any>} answers */
export const unansweredCount = (questions, answers) => questions.filter((q) => !isAnswered(answers[q.id])).length;

/** Minutes for announcements: "10 minutos", "1 minuto". @param {number} ms */
export function secondsLeftText(ms) {
  return plural(Math.max(1, Math.round(ms / 60_000)), 'minuto', 'minutos');
}

/**
 * Sentence for the confirmation before handing in a paper.
 * @param {{ unanswered: number, remainingMs: number }} input
 */
export function describeSubmit({ unanswered, remainingMs }) {
  const time = remainingMs < 45_000 ? 'menos de un minuto' : secondsLeftText(remainingMs);
  const left = remainingMs < 45_000 ? `Te queda ${time}` : remainingMs < 90_000 && time === '1 minuto' ? `Te queda ${time}` : `Te quedan ${time}`;
  if (unanswered === 0) return `Has respondido todo. ${left}.`;
  const blanks = unanswered === 1 ? 'Te queda 1 pregunta sin responder' : `Te quedan ${unanswered} preguntas sin responder`;
  return `${blanks} y ${time}.`;
}

const WARNING_MINUTES = [10, 5, 1];

/**
 * Time warning crossed between two readings of the clock: 10, 5 or 1 minute (the lowest one if a long gap
 * skipped several), or null.
 * @param {number} previousMs
 * @param {number} currentMs
 * @returns {10|5|1|null}
 */
export function warningCrossed(previousMs, currentMs) {
  if (currentMs >= previousMs) return null;
  const crossed = WARNING_MINUTES.filter((m) => previousMs > m * 60_000 && currentMs <= m * 60_000);
  return crossed.length ? /** @type {10|5|1} */ (Math.min(...crossed)) : null;
}

/**
 * Answers to save, in batches of at most 60 (the API limit), skipping ids without an answer.
 * @param {string[]} ids
 * @param {Record<string, any>} answers
 */
export function answerBatches(ids, answers) {
  const items = ids.filter((id) => answers[id]).map((id) => ({ questionId: id, response: answers[id] }));
  const batches = [];
  for (let i = 0; i < items.length; i += 60) batches.push(items.slice(i, i + 60));
  return batches;
}

const PASS_GAP_MS = 5000;
const AFTER_PART_MS = 8000;

/**
 * What the Listening paper plays on its own (§8.13): Part 1 each extract twice in a row; Parts 2 and 4 the whole
 * script twice with 5 s between passes; Part 3 the five speakers and then all of them again.
 * @param {any[]} tasks the four Listening tasks in order (public payloads)
 * @returns {{ taskIndex: number, part: number, label: string, pass: 1|2, turns: any[], gapAfterMs: number }[]}
 */
export function buildExamAudioPlan(tasks) {
  const plan = [];
  tasks.forEach((task, taskIndex) => {
    const part = Number(task.type.split('.p')[1]);
    if (task.type === 'listening.p1') {
      task.questions.forEach((q, i) => {
        const last = i === task.questions.length - 1;
        for (const pass of /** @type {const} */ ([1, 2])) {
          plan.push({ taskIndex, part, label: `Parte 1, extracto ${q.n}`, pass, turns: q.script, gapAfterMs: pass === 1 ? 2000 : last ? AFTER_PART_MS : 4000 });
        }
      });
      return;
    }
    const turns = task.type === 'listening.p3' ? task.questions.flatMap((q) => q.script) : task.script;
    for (const pass of /** @type {const} */ ([1, 2])) {
      plan.push({ taskIndex, part, label: `Parte ${part}, escucha ${pass} de 2`, pass, turns, gapAfterMs: pass === 1 ? PASS_GAP_MS : AFTER_PART_MS });
    }
  });
  return plan;
}

/** Position of a scale score on the 80-190 axis, in percent (clamped). @param {number} scale */
export function scaleBandPosition(scale) {
  return Math.max(0, Math.min(100, ((scale - 80) / 110) * 100));
}

/**
 * Grade text from the server's `overall` (§6.10): "Grado B (B2)", "Nivel B1", "Sin certificado" or "< 122 (no se informa)".
 * @param {{ grade: string|null, cefr: string|null, scale: number|null }} overall
 */
export function gradeLabel({ grade, cefr, scale }) {
  if (scale == null) return '';
  if (['A', 'B', 'C'].includes(grade ?? '')) return `Grado ${grade} (${cefr})`;
  if (grade === 'B1') return 'Nivel B1';
  return scale < 122 ? '< 122 (no se informa)' : 'Sin certificado';
}
