import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/', 'node_modules/', 'test-results/', 'playwright-report/', 'capturas/', 'assets-src/'] },
  js.configs.recommended,
  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
  },
  {
    // La física y el circuito deben correr en Node: sin Three.js ni DOM.
    files: ['src/fisica/**/*.ts', 'src/circuito/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['three', 'three/*', '**/render/**', '**/interfaz/**'] }],
      'no-restricted-globals': ['error', 'window', 'document', 'navigator', 'performance'],
    },
  },
  {
    files: ['src/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Usa nucleo/aleatorio con semilla.' },
      ],
    },
  },
  {
    files: ['herramientas/**/*.{mjs,js}'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly', URL: 'readonly', Buffer: 'readonly', document: 'readonly', setTimeout: 'readonly', btoa: 'readonly' } },
  },
  {
    files: ['src/pwa/*.js'],
    languageOptions: { globals: { self: 'readonly', caches: 'readonly', fetch: 'readonly', Request: 'readonly', URL: 'readonly' } },
  },
);
