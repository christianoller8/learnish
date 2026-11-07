import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { readContentDir } from '../../src/content-schema/read-dir.js';
import { formatReport } from '../../src/content-schema/report.js';
import { validateContent } from '../../src/content-schema/validate.js';
import { FIXTURES_DIR, REPO_ROOT, fixtureFiles } from './helpers.js';

// These tests spawn child processes, which is slow on a busy Windows machine.
vi.setConfig({ testTimeout: 60000 });

const SCRIPT =join(REPO_ROOT, 'server', 'scripts', 'validate-content.js');
const cli = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

const tmp = mkdtempSync(join(tmpdir(), 'learnish-cli-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));

describe('validate-content CLI', () => {
  it('exits 0 on the fixtures and prints the count table', () => {
    const run = cli('--dir', FIXTURES_DIR);
    expect(run.status).toBe(0);
    expect(run.stdout).toMatch(/rue\.p1\s+1\s+1\s+0\s+2/);
    expect(run.stdout).toMatch(/OK: 0 errors/);
  });

  it('exits 1 when there are errors', () => {
    const dir = join(tmp, 'bad');
    mkdirSync(join(dir, 'tasks'), { recursive: true });
    writeFileSync(join(dir, 'tasks', 'x.json'), '{ nope');
    const run = cli('--dir', dir);
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/\[json-parse\]/);
  });

  it('treats a missing folder as empty', () => {
    const run = cli('--dir', join(tmp, 'does-not-exist'));
    expect(run.status).toBe(0);
    expect(run.stdout).toMatch(/does not exist/);
    expect(run.stdout).toMatch(/\(no tasks\)/);
  });

  it('fails strict mode on the fixtures (volumes) and passes partial', () => {
    expect(cli('--strict', '--dir', FIXTURES_DIR).status).toBe(1);
    expect(cli('--partial', '--dir', FIXTURES_DIR).status).toBe(0);
  });

  it('rejects unknown arguments and a missing --dir value', () => {
    expect(cli('--wat').status).toBe(2);
    expect(cli('--dir').status).toBe(2);
  });

  it('validates the real content folder by default', () => {
    expect(cli('--partial').status).toBe(0);
  });
});

describe('formatReport', () => {
  it('lists errors and warnings with file, path and code', () => {
    const files = fixtureFiles().filter((f) => f.path !== 'tasks/rue/mock1-rue-p1.json');
    const result = validateContent(files);
    const text = formatReport(result, { dir: 'x', mode: 'default' });
    expect(text).toMatch(/Errors \(1\):/);
    expect(text).toMatch(/\[missing-reference\] exams\/mock-1\.json \/papers\/0\/tasks\/0/);
    expect(text).toMatch(/Warnings \(/);
    expect(text).toMatch(/FAILED: 1 errors/);
  });

  it('reads the fixture folder', () => {
    expect(readContentDir(FIXTURES_DIR).files).toHaveLength(41);
  });
});
