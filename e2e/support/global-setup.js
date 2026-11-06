import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';

// Every run gets its own data folder (playwright.config.js). Here the folders of previous runs are removed;
// one still locked by a server that is running is skipped and cleaned up by a later run.
export default function globalSetup() {
  const current = process.env.LEARNISH_E2E_DATA_DIR;
  mkdirSync('test-results', { recursive: true });
  for (const name of readdirSync('test-results')) {
    if (!name.startsWith('e2e-data') || (current && name === basename(current))) continue;
    try {
      rmSync(join('test-results', name), { recursive: true, force: true });
    } catch {
      // Locked (EPERM on Windows): leave it for the next run.
    }
  }
  if (current) mkdirSync(current, { recursive: true });
}
