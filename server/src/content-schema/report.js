import { TASK_TYPES } from './constants.js';

const pad = (value, width) => String(value).padEnd(width);
const padNum = (value, width) => String(value).padStart(width);

function formatIssue(issue) {
  const where = [issue.file, issue.path].filter(Boolean).join(' ');
  return `  [${issue.code}] ${where ? `${where}: ` : ''}${issue.message}`;
}

/**
 * Text report of a validation run: count table, errors and warnings.
 * @param {ReturnType<import('./validate.js').validateContent>} result
 * @param {{ dir: string, mode: string, exists?: boolean }} context
 * @returns {string}
 */
export function formatReport(result, { dir, mode, exists = true }) {
  const { summary, errors, warnings } = result;
  const lines = [`Content: ${dir} (mode: ${mode})`];
  if (!exists) lines.push('  The folder does not exist; it is treated as empty.');

  lines.push('', `${pad('Type', 14)}${padNum('practice', 10)}${padNum('mock', 6)}${padNum('minitest', 10)}${padNum('total', 7)}`);
  for (const type of TASK_TYPES) {
    const row = summary.byType[type];
    if (!row) continue;
    lines.push(`${pad(type, 14)}${padNum(row.practice, 10)}${padNum(row.mock, 6)}${padNum(row.minitest, 10)}${padNum(row.total, 7)}`);
  }
  if (Object.keys(summary.byType).length === 0) lines.push('(no tasks)');
  lines.push(
    '',
    `Theory: ${summary.theory.grammar} grammar, ${summary.theory.guide} guides · Decks: ${summary.decks} (${summary.cards} cards) · Exams: ${summary.exams}`,
    `Files: ${summary.files} read, ${summary.valid} valid`,
  );

  if (errors.length > 0) lines.push('', `Errors (${errors.length}):`, ...errors.map(formatIssue));
  if (warnings.length > 0) lines.push('', `Warnings (${warnings.length}):`, ...warnings.map(formatIssue));
  lines.push('', errors.length === 0 ? `OK: 0 errors, ${warnings.length} warnings.` : `FAILED: ${errors.length} errors, ${warnings.length} warnings.`);
  return lines.join('\n');
}
