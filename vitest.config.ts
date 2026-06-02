import { defineConfig } from 'vitest/config';

// Per-project timeout: vitest's `projects` configs do NOT inherit root `test`
// options, so testTimeout must be set inside each project. Default 5s is too
// tight for component renders under transient load — a starved worker trips
// "Test timed out in 5000ms" on a different render test each run. 20s is ample
// headroom (real renders take <1s) while still failing a genuinely hung test.
const TEST_TIMEOUT = 20_000;

export default defineConfig({
  test: {
    // Cap worker parallelism (8-core machine) so the test run leaves CPU
    // headroom for the always-on Ollama + bridge. One worker per core
    // oversubscribes the CPU and starves timing-sensitive render tests, which
    // then intermittently fail only in the full concurrent run (each project
    // passes alone). 4 keeps tests fast without contending for every core.
    // (maxWorkers IS a global pool option — it applies across projects.)
    maxWorkers: 4,
    projects: [
      {
        test: {
          name: 'unit',
          include: ['src/__tests__/**/*.test.{ts,tsx}', 'src/__tests__/**/*.type-test.ts'],
          environment: 'jsdom',
          setupFiles: ['./src/__tests__/setup-rtl.ts'],
          testTimeout: TEST_TIMEOUT,
        },
      },
      {
        test: {
          name: 'features',
          include: ['tests/features/**/*.test.ts'],
          setupFiles: ['tests/features/setup.ts'],
          testTimeout: TEST_TIMEOUT,
        },
      },
      {
        test: {
          name: 'api',
          include: ['tests/api/**/*.test.ts'],
          setupFiles: ['tests/api/setup.ts'],
          // Real LLM calls via /ai/claude/query take tens of seconds; the
          // opt-in AI tests (RUN_AI_TESTS=1) need headroom. Non-AI REST tests
          // finish in milliseconds, so the higher ceiling costs them nothing.
          testTimeout: 120_000,
        },
      },
      {
        test: {
          name: 'scripts',
          include: ['scripts/__tests__/**/*.test.mjs'],
          testTimeout: TEST_TIMEOUT,
        },
      },
    ],
  },
});
