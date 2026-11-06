import { mkdirSync, rmSync } from 'node:fs';

// Empties the E2E data folder so every run starts from a fresh database.
export default function globalSetup() {
  rmSync('test-results/e2e-data', { recursive: true, force: true });
  mkdirSync('test-results/e2e-data', { recursive: true });
}
