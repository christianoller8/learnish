import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { readContentDir } from '../../src/content-schema/read-dir.js';
import { validateContent } from '../../src/content-schema/validate.js';
import { formatReport } from '../../src/content-schema/report.js';
import { REPO_ROOT } from './helpers.js';

// The real content is ~180 files; validating it is slow on a busy machine.
vi.setConfig({ testTimeout: 60000 });

const MODE =process.env.CONTENT_VALIDATION_MODE ?? 'default';

describe('content/', () => {
  it(`has no validation errors (mode: ${MODE})`, () => {
    const dir = join(REPO_ROOT, 'content');
    const { exists, files } = readContentDir(dir);
    const result = validateContent(files, { mode: MODE });
    if (result.errors.length > 0) console.error(formatReport(result, { dir, mode: MODE, exists }));
    expect(result.errors).toEqual([]);
  });
});
