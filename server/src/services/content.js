// ContentService: catalogue, tasks, theory pages and exams for the client (ARCHITECTURE §7.3).
import { accuracy } from '../domain/attempt-rules.js';
import { COMPONENT_IDS, COMPONENT_LABELS, componentOfType, typeDescriptionEs, typeNameEs } from '../domain/components.js';
import { MINUTES } from '../domain/week.js';
import { idempotencyKey, xpFor } from '../domain/xp.js';
import { notFound } from './common.js';

const PAPER_LABELS = { rue: 'Reading y Use of English', writing: 'Writing', listening: 'Listening', speaking: 'Speaking' };
const PASS_RATIO = 0.8;

export function createContentService({ adapters, clock, gamification }) {
  const { uow, content, generated, attempts, writing, speaking, theory } = adapters;

  function maxScoreOf(task) {
    if (task.type.startsWith('writing.')) return 20;
    if (task.type.startsWith('speaking.')) return 60;
    const questions = task.pool === 'generated' ? generated.listQuestions(task.id) : content.listQuestions(task.id);
    return questions.reduce((total, q) => total + q.marks, 0);
  }

  /** Status and best score of a task for the user. */
  function taskState(task) {
    if (task.type.startsWith('writing.')) {
      const rows = writing.listByTask(task.id);
      const submitted = rows.filter((r) => r.status === 'submitted');
      const totals = submitted.map((r) => r.selfTotal).filter((v) => v !== null);
      return {
        status: submitted.length ? 'completed' : rows.length ? 'started' : 'new',
        bestScore: totals.length ? Math.max(...totals) : null,
        sessions: rows.length,
        lastActivityAt: rows.length ? Math.max(...rows.map((r) => r.updatedAt)) : null,
      };
    }
    if (task.type.startsWith('speaking.')) {
      const rows = speaking.listAssessments({ taskId: task.id });
      return {
        status: rows.length ? 'completed' : 'new',
        bestScore: rows.length ? Math.max(...rows.map((r) => r.rawTotal)) : null,
        sessions: rows.length,
        lastActivityAt: rows.at(-1)?.createdAt ?? null,
      };
    }
    const row = attempts.taskProgress([task.id])[0];
    return {
      status: row.completedSessions > 0 ? 'completed' : row.sessions > 0 ? 'started' : 'new',
      bestScore: row.bestScore,
      sessions: row.sessions,
      lastActivityAt: row.lastAt,
    };
  }

  function catalog() {
    const practice = content.listTasks({ pool: 'practice' });
    const byType = new Map(attempts.aggregateFirstAttempts({ by: 'type' }).map((row) => [row.key, row]));
    const papers = ['rue', 'listening', 'writing', 'speaking'].map((paper) => {
      const types = [...new Set(practice.filter((t) => t.paper === paper).map((t) => t.type))].map((type) => {
        const tasks = practice.filter((t) => t.type === type);
        const row = byType.get(type);
        return {
          type,
          part: tasks[0].part,
          component: componentOfType(type),
          titleEs: typeNameEs(type),
          descriptionEs: typeDescriptionEs(type),
          taskCount: tasks.length,
          questionCount: tasks.reduce((total, t) => total + t.questionIds.length, 0),
          completedTasks: tasks.filter((t) => taskState(t).status === 'completed').length,
          accuracy: row ? accuracy(row.score, row.maxScore) : null,
        };
      });
      return { paper, labelEs: PAPER_LABELS[paper], types };
    });
    return { components: COMPONENT_IDS.map((id) => ({ id, labelEs: COMPONENT_LABELS[id] })), papers };
  }

  function listTasks({ type, paper, pool = 'practice' } = {}) {
    const items = content.listTasks({ type, paper, pool }).map((task) => {
      const state = taskState(task);
      return {
        id: task.id,
        type: task.type,
        title: task.title,
        difficulty: task.difficulty,
        tags: task.tags,
        questionCount: task.questionIds.length,
        status: state.status,
        bestScore: state.bestScore,
        maxScore: maxScoreOf(task),
        lastActivityAt: state.lastActivityAt,
      };
    });
    return { items };
  }

  function getTask(id) {
    const curated = content.getTask(id);
    const task = curated ?? generated.getTask(id);
    if (!task) throw notFound('No existe esa tarea.');
    const state = taskState(task);
    return {
      task: task.publicPayload,
      progress: { status: state.status, bestScore: state.bestScore, maxScore: maxScoreOf(task), sessions: state.sessions },
      // R18: generated exercises answer with origin 'generated' and their own block.
      origin: curated ? 'content' : 'generated',
      generated: curated ? null : { status: task.status, model: task.model, createdAt: task.createdAt, topic: task.topic, flagNote: task.flagNote, warnings: task.warnings },
    };
  }

  function miniTestOf(page) {
    const taskId = page.payload.miniTestTaskId;
    const task = taskId ? content.getTask(taskId) : null;
    if (!task) return null;
    const row = attempts.taskProgress([taskId])[0];
    const bestRatio = row.bestMax ? row.bestScore / row.bestMax : null;
    return { taskId, questionCount: task.questionIds.length, bestRatio, passed: bestRatio !== null && bestRatio >= PASS_RATIO };
  }

  function readAtOf(id) {
    return theory.listRead().find((r) => r.topicId === id)?.readAt ?? null;
  }

  function listTheory() {
    return {
      items: content.listTheory().map((page) => ({
        id: page.id,
        kind: page.kind,
        title: page.payload.title,
        titleEs: page.payload.titleEs,
        summaryEs: page.payload.summaryEs,
        tags: page.payload.tags,
        readAt: readAtOf(page.id),
        miniTest: miniTestOf(page),
      })),
    };
  }

  function getTheory(id) {
    const page = content.getTheory(id);
    if (!page) throw notFound('No existe esa ficha de teoría.');
    return { topic: page.payload, readAt: readAtOf(id), miniTest: miniTestOf(page) };
  }

  function markTheoryRead(id) {
    if (!content.getTheory(id)) throw notFound('No existe esa ficha de teoría.');
    return uow.transaction(() => {
      const now = clock.now();
      const first = theory.markRead(id, now);
      const items = first ? [{ ...xpFor('theory_read'), refType: 'theory', refId: id, idempotencyKey: idempotencyKey('theory_read', id) }] : [];
      const rewards = gamification.apply(first ? { now, day: clock.today(), minutes: MINUTES.theoryRead } : {}, items);
      return { readAt: readAtOf(id), rewards };
    });
  }

  return { catalog, listTasks, getTask, listTheory, getTheory, markTheoryRead };
}
