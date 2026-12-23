import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['pruebas/unidad/**/*.test.ts'], environment: 'node' },
});
