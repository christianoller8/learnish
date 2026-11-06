// Cross-file content rules (ARCHITECTURE §5.17): references between files.
import { examReferences } from './rules.js';

/**
 * Checks the references of the given (still valid) entries.
 * A reference to a file that is missing, or was discarded as invalid, is a warning in
 * `partial` mode and an error otherwise. A reference that resolves but points at the wrong
 * kind of task is always an error.
 *
 * @param {{ path: string, kind: string, id: string, data: any }[]} entries
 * @param {{ mode: string, referencedByExam: Map<string, string[]> }} options
 *   `referencedByExam` maps a task id to the exam files that name it (schema-valid exams only).
 * @returns {{ severity: 'error'|'warning', file: string, path: string, code: string, message: string }[]}
 */
export function checkReferences(entries, { mode, referencedByExam }) {
  const issues = [];
  const byId = new Map(entries.map((e) => [e.id, e]));
  const partial = mode === 'partial';

  for (const entry of entries) {
    const add = (severity, path, code, message) => issues.push({ severity, file: entry.path, path, code, message });
    const missing = (path, what, id) => add(partial ? 'warning' : 'error', path, 'missing-reference', `${what} "${id}" does not exist or is invalid`);

    if (entry.kind === 'task') checkTaskRefs(entry, byId, add, missing, referencedByExam, partial);
    else if (entry.kind === 'theory') checkTheoryRefs(entry, byId, add, missing);
    else if (entry.kind === 'exam') checkExamRefs(entry, byId, add, missing, referencedByExam);
  }
  return issues;
}

function checkTaskRefs(entry, byId, add, missing, referencedByExam, partial) {
  const { data } = entry;
  if (data.type === 'speaking.p4') {
    const related = byId.get(data.relatedTaskId);
    if (!related || related.kind !== 'task') {
      missing('/relatedTaskId', 'related task', data.relatedTaskId);
    } else {
      if (related.data.type !== 'speaking.p3') add('error', '/relatedTaskId', 'related-task-type', `"${data.relatedTaskId}" must be a speaking.p3 task`);
      if (related.data.pool !== data.pool) add('error', '/relatedTaskId', 'related-task-pool', `"${data.relatedTaskId}" must belong to the same pool (${data.pool})`);
    }
  }
  if (data.type === 'drill') {
    const theory = byId.get(data.topicId);
    if (!theory || theory.kind !== 'theory') {
      missing('/topicId', 'theory page', data.topicId);
    } else if (theory.data.kind !== 'grammar' || theory.data.miniTestTaskId !== data.id) {
      add('error', '/topicId', 'drill-topic-mismatch', `theory page "${data.topicId}" must be a grammar page whose miniTestTaskId is "${data.id}"`);
    }
  }
  if (data.pool === 'mock' && !referencedByExam.has(data.id)) {
    add(partial ? 'warning' : 'error', '/pool', 'mock-task-unreferenced', 'a mock task must appear in exactly one exam (content/exams/)');
  }
}

function checkTheoryRefs(entry, byId, add, missing) {
  const { data } = entry;
  if (data.kind !== 'grammar') return;
  const test = byId.get(data.miniTestTaskId);
  if (!test || test.kind !== 'task') {
    missing('/miniTestTaskId', 'mini-test', data.miniTestTaskId);
    return;
  }
  // Only drills may use the "mt-" prefix (rules.js), so a resolved mini-test is always a drill.
  if (test.data.topicId !== data.id) add('error', '/miniTestTaskId', 'minitest-topic', `the topicId of "${data.miniTestTaskId}" must be "${data.id}"`);
}

function checkExamRefs(entry, byId, add, missing, referencedByExam) {
  for (const ref of examReferences(entry.data)) {
    const task = byId.get(ref.id);
    if (!task || task.kind !== 'task') {
      missing(ref.path, 'task', ref.id);
      continue;
    }
    if (!ref.types.includes(task.data.type)) add('error', ref.path, 'exam-task-type', `"${ref.id}" must be a ${ref.types.join(' or ')} task, not ${task.data.type}`);
    else if (task.data.pool !== 'mock') add('error', ref.path, 'exam-task-pool', `"${ref.id}" must have pool "mock"`);
    const owners = referencedByExam.get(ref.id) ?? [];
    if (owners[0] !== entry.path) add('error', ref.path, 'mock-task-multiple-exams', `"${ref.id}" is already used by ${owners[0]}; a mock task belongs to exactly one exam`);
  }
}
