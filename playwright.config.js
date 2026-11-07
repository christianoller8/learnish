import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// E2E runs against the real server with the fixture content (ARCHITECTURE §10.5). While the server is not
// integrated yet (or with LEARNISH_E2E_MOCK=1) it falls back to e2e/support/mock-server.mjs, which serves
// client/dist and a small subset of the REST contract.
const useMock = process.env.LEARNISH_E2E_MOCK === '1' || !existsSync('server/src/main.js');
// Each parallel agent/worktree sets its own LEARNISH_E2E_PORT so it never reuses another tree's server.
const port = Number(process.env.LEARNISH_E2E_PORT ?? 5399);
// A fresh data folder per run: Playwright starts the server (which opens SQLite) before globalSetup, so the
// folder cannot be emptied in place on Windows (EPERM). Workers inherit the variable, so every process agrees.
process.env.LEARNISH_E2E_DATA_DIR ??= `test-results/e2e-data-${Date.now()}`;
const dataDir = process.env.LEARNISH_E2E_DATA_DIR;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.spec.js',
  globalSetup: './e2e/support/global-setup.js',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [['list']],
  outputDir: 'test-results/e2e-output',
  use: {
    channel: 'msedge',
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'retain-on-failure',
    locale: 'es-ES',
    // A synthetic microphone for the Speaking recorder (no prompt, no real device).
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  },
  webServer: {
    command: useMock ? 'node e2e/support/mock-server.mjs' : 'node --disable-warning=ExperimentalWarning server/src/main.js',
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      PORT: String(port),
      LEARNISH_PORT: String(port),
      LEARNISH_DATA_DIR: dataDir,
      LEARNISH_CONTENT_DIR: 'server/test/fixtures/content',
      LEARNISH_NO_BROWSER: '1',
      // Deterministic end-to-end runs: a simulated Claude (never calls Anthropic) and AES instead of PowerShell for the key.
      LEARNISH_AI_FAKE: '1',
      LEARNISH_SECRET_CIPHER: 'aes-gcm',
    },
  },
});
