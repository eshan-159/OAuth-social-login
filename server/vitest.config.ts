import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Tests share one Postgres database, so run files one after another.
    fileParallelism: false,
    hookTimeout: 30000,
  },
});
