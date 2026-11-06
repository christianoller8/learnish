import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';

export default [
  {
    ignores: [
      'app/**',
      'project/**',
      'docs/**',
      '**/node_modules/**',
      '**/dist/**',
      'coverage/**',
      '**/coverage/**',
      'test-results/**',
      'playwright-report/**',
      '.claude/**',
      // Old v1 code, deleted by FE-FOUNDATION.
      'client/src/App.jsx',
      'client/src/views/**',
      'client/src/components/**',
      'client/src/utils/**',
      'client/src/data/**',
    ],
  },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  },
  {
    files: ['server/**/*.js', 'scripts/**/*.{js,mjs}', 'e2e/**/*.js', '*.config.js', 'client/vite.config.js'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['client/**/*.{js,jsx}'],
    ignores: ['client/vite.config.js'],
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.flat.recommended.rules,
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
    },
  },
  {
    files: ['client/**/*.{js,jsx}'],
    ignores: ['client/vite.config.js'],
    ...jsxA11y.flatConfigs.recommended,
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
];
