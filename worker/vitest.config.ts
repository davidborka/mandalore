import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
      '@mandalore/shared': resolve(__dirname, '../shared/src/index.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Worker tests write to a temporary SQLite file — disable parallelism
    // to avoid cross-test interference until we add per-test file paths.
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
    // Sensible ceiling so a hung test doesn't stall CI forever.
    testTimeout: 20_000,
  },
});
