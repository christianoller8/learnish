import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.js'],
    testTimeout: 30000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.js'],
      reporter: ['text-summary', 'text'],
      // Minimum coverage per area (ARCHITECTURE §10.3).
      thresholds: {
        'src/domain/**': { lines: 90, branches: 90 },
        'src/content-schema/**': { lines: 85, branches: 80 },
        // Phase 1 (BE): enable once src/services/** has files.
        // 'src/services/**': { lines: 80, branches: 70 },
      },
    },
  },
});
