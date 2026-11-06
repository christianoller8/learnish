#!/usr/bin/env node
// CLI of the content validator (ARCHITECTURE §5.17).
//   node server/scripts/validate-content.js [--partial | --strict] [--dir <path>]
// Exit code 1 when there are errors.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatReport } from '../src/content-schema/report.js';
import { readContentDir } from '../src/content-schema/read-dir.js';
import { validateContent } from '../src/content-schema/validate.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);

let mode = 'default';
let dir = resolve(repoRoot, 'content');
for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === '--partial') mode = 'partial';
  else if (arg === '--strict') mode = 'strict';
  else if (arg === '--dir') {
    if (!args[i + 1]) {
      console.error('--dir needs a path');
      process.exit(2);
    }
    dir = resolve(process.cwd(), args[(i += 1)]);
  } else {
    console.error(`Unknown argument "${arg}". Usage: validate-content.js [--partial | --strict] [--dir <path>]`);
    process.exit(2);
  }
}

const { exists, files } = readContentDir(dir);
const result = validateContent(files, { mode });
console.log(formatReport(result, { dir, mode, exists }));
process.exit(result.errors.length > 0 ? 1 : 0);
