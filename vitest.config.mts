import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/web/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // OpenCV.js (wasm) is loaded once per worker: keep a single fork
    pool: 'forks',
    maxWorkers: 1,
  },
});
