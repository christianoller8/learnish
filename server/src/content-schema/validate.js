import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { LEDGER_PATH } from './constants.js';
import { checkReferences } from './refs.js';
import { checkExam, checkTask, checkTheory, checkVocab } from './rules.js';
import { schemaNameFor, validateSchema } from './schemas.js';
import { baseName, canonicalHash, kindFromPath, normalizePath } from './util.js';
import { checkVolumes } from './volumes.js';

/**
 * @typedef {{ path: string, text?: string, data?: unknown }} ContentInputFile
 *   `path` is relative to the content folder (`tasks/rue/rue-p1-001.json`). Pass either the raw
 *   `text` (parsed here, so a broken file becomes an error of that file) or the parsed `data`.
 * @typedef {{ path: string, kind: 'task'|'theory'|'vocab'|'exam', id: string, data: any }} ValidFile
 * @typedef {{ file: string, path: string, code: string, message: string }} Issue
 */

export const MODES = ['default', 'partial', 'strict'];

const ledgerValidator = (() => {
  let compiled = null;
  return () => {
    if (!compiled) {
      const ajv = new Ajv({ allErrors: false, strict: true });
      addFormats(ajv);
      compiled = ajv.compile({
        type: 'object',
        additionalProperties: {
          type: 'object',
          properties: {
            sha256: { type: 'string', pattern: '^[0-9a-f]{64}$' },
            verdict: { enum: ['ok', 'fix'] },
            reviewedAt: { type: 'string', format: 'date' },
          },
          required: ['sha256', 'verdict', 'reviewedAt'],
          additionalProperties: false,
        },
      });
    }
    return compiled;
  };
})();

function parseInput(file) {
  if (file.data !== undefined) return { data: file.data };
  try {
    return { data: JSON.parse(file.text ?? '') };
  } catch (error) {
    return { error: error.message };
  }
}

/**
 * Validates the content files (ARCHITECTURE §5.17).
 *
 * Modes: `default` (schema, internal rules and cross-file references as errors), `partial`
 * (references to files that are not there are warnings) and `strict` (default plus the
 * volumes of §5.16 as errors).
 *
 * `valid` holds the files without errors; a file that references a discarded file is
 * discarded too. `review-ledger.json`, when present, only produces warnings.
 *
 * @param {ContentInputFile[]} files
 * @param {{ mode?: 'default'|'partial'|'strict' }} [options]
 * @returns {{ valid: ValidFile[], errors: Issue[], warnings: Issue[], summary: ReturnType<typeof summarise> }}
 */
export function validateContent(files, { mode = 'default' } = {}) {
  if (!MODES.includes(mode)) throw new Error(`Unknown validation mode "${mode}"; expected one of ${MODES.join(', ')}`);

  /** @type {Issue[]} */
  const errors = [];
  /** @type {Issue[]} */
  const warnings = [];
  const addError = (file, path, code, message) => errors.push({ file, path, code, message });
  const addWarning = (file, path, code, message) => warnings.push({ file, path, code, message });

  const sorted = [...files].map((f) => ({ ...f, path: normalizePath(f.path) })).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const ledgerFile = sorted.find((f) => f.path === LEDGER_PATH);
  const contentFiles = sorted.filter((f) => f.path !== LEDGER_PATH);

  // 1. Parse, schema, file name and per-file rules.
  /** @type {ValidFile[]} */
  let candidates = [];
  const schemaValidExams = [];
  for (const file of contentFiles) {
    const parsed = parseInput(file);
    if (parsed.error) {
      addError(file.path, '', 'json-parse', `the file is not valid JSON: ${parsed.error}`);
      continue;
    }
    const { data } = parsed;
    const kind = kindFromPath(file.path);
    if (!kind) {
      addError(file.path, '', 'unknown-location', 'content files must live under tasks/, theory/, vocab/ or exams/');
      continue;
    }
    const schemaName = schemaNameFor(kind, data);
    if (!schemaName) {
      addError(file.path, '/type', 'unknown-type', 'the task has no valid "type"');
      continue;
    }
    const schemaIssues = validateSchema(schemaName, data);
    if (schemaIssues.length > 0) {
      for (const issue of schemaIssues) addError(file.path, issue.path, 'schema', issue.message);
      continue;
    }
    const id = kind === 'vocab' ? data.deck : data.id;
    const entry = { path: file.path, kind, id, data };
    if (kind === 'exam') schemaValidExams.push(entry);
    if (baseName(file.path) !== id) {
      addError(file.path, kind === 'vocab' ? '/deck' : '/id', 'id-filename-mismatch', `the file name must be "${id}.json"`);
      continue;
    }
    const rules = { task: checkTask, theory: checkTheory, vocab: checkVocab, exam: checkExam }[kind](data);
    for (const issue of rules.errors) addError(file.path, issue.path, issue.code, issue.message);
    for (const issue of rules.warnings) addWarning(file.path, issue.path, issue.code, issue.message);
    if (rules.errors.length === 0) candidates.push(entry);
  }

  // 2. Ids are unique across the whole content (tasks, pages, decks, cards, exams).
  const owners = new Map();
  const claim = (entry, id, path) => {
    const first = owners.get(id);
    if (first) {
      addError(entry.path, path, 'duplicate-id', `the id "${id}" is already used by ${first}`);
      return false;
    }
    owners.set(id, `${entry.path}${path}`);
    return true;
  };
  candidates = candidates.filter((entry) => {
    let ok = claim(entry, entry.id, entry.kind === 'vocab' ? '/deck' : '/id');
    if (entry.kind === 'vocab') {
      entry.data.cards.forEach((card, i) => {
        ok = claim(entry, card.id, `/cards/${i}/id`) && ok;
      });
    }
    return ok;
  });

  // 3. References between files, repeated until no file loses a dependency.
  const referencedByExam = new Map();
  for (const exam of schemaValidExams) {
    for (const id of new Set(exam.data.papers.flatMap((p) => (p.tasks ?? [p.part1, ...(p.part2Options ?? [])])))) {
      referencedByExam.set(id, [...(referencedByExam.get(id) ?? []), exam.path]);
    }
  }
  const reported = new Set();
  for (;;) {
    const issues = checkReferences(candidates, { mode, referencedByExam });
    const dropped = new Set();
    for (const issue of issues) {
      const key = `${issue.severity}|${issue.file}|${issue.path}|${issue.code}|${issue.message}`;
      if (reported.has(key)) continue;
      reported.add(key);
      (issue.severity === 'error' ? addError : addWarning)(issue.file, issue.path, issue.code, issue.message);
      if (issue.severity === 'error') dropped.add(issue.file);
    }
    if (dropped.size === 0) break;
    candidates = candidates.filter((entry) => !dropped.has(entry.path));
  }

  // 4. Volumes (strict only).
  if (mode === 'strict') {
    for (const shortfall of checkVolumes(candidates)) addError('', '', shortfall.code, shortfall.message);
  }

  // 5. Review ledger (warnings only).
  if (ledgerFile) checkLedger(ledgerFile, candidates, addWarning);

  const valid = candidates;
  return { valid, errors, warnings, summary: summarise(contentFiles.length, valid, errors, warnings) };
}

function checkLedger(ledgerFile, entries, addWarning) {
  const parsed = parseInput(ledgerFile);
  const validate = ledgerValidator();
  if (parsed.error || !validate(parsed.data)) {
    addWarning(LEDGER_PATH, '', 'ledger-invalid', parsed.error ? `the review ledger is not valid JSON: ${parsed.error}` : 'the review ledger does not have the expected shape');
    return;
  }
  for (const entry of entries) {
    const record = parsed.data[entry.id];
    if (!record) continue;
    if (record.sha256 !== canonicalHash(entry.data)) {
      addWarning(entry.path, '', 'review-stale', `the file changed after its review (${record.reviewedAt}); it needs another review`);
    } else if (record.verdict === 'fix') {
      addWarning(entry.path, '', 'review-fix', `the reviewer asked for fixes (${record.reviewedAt})`);
    }
  }
}

/**
 * Counts of the valid content, for the CLI table.
 * @param {number} fileCount
 * @param {ValidFile[]} valid
 * @param {Issue[]} errors
 * @param {Issue[]} warnings
 */
export function summarise(fileCount, valid, errors, warnings) {
  const byType = {};
  let cards = 0;
  const theory = { grammar: 0, guide: 0 };
  let decks = 0;
  let exams = 0;
  for (const { kind, data } of valid) {
    if (kind === 'task') {
      byType[data.type] ??= { practice: 0, mock: 0, minitest: 0, total: 0 };
      byType[data.type][data.pool] += 1;
      byType[data.type].total += 1;
    } else if (kind === 'theory') theory[data.kind] += 1;
    else if (kind === 'vocab') {
      decks += 1;
      cards += data.cards.length;
    } else exams += 1;
  }
  return {
    files: fileCount,
    valid: valid.length,
    errorCount: errors.length,
    warningCount: warnings.length,
    byType,
    theory,
    decks,
    cards,
    exams,
  };
}
