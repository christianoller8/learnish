import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev: Vite on 5173 (the origin that holds the legacy localStorage) proxies /api to the local server.
// `changeOrigin: false` keeps the browser Host header, which the server allows in --dev mode.
export default defineConfig({
  base: '/',
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:5317', changeOrigin: false },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
    css: false,
    coverage: {
      provider: 'v8',
      include: ['src/lib/**/*.{js,jsx}'],
      exclude: ['src/lib/**/*.test.{js,jsx}', 'src/lib/api/types.js'],
      thresholds: {
        'src/lib/**': { lines: 80, branches: 70 },
      },
    },
  },
});
