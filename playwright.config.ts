import { defineConfig } from '@playwright/test';

const port = 3100;
const managedBaseURL = `http://127.0.0.1:${port}`;
const baseURL = process.env.PLAYWRIGHT_BASE_URL || managedBaseURL;

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  // Parallelize across files (one worker per file), but run each file's tests
  // sequentially. Each spec shares a per-file runId and a destructive afterAll
  // cleanup keyed on that runId; fullyParallel would split a file's tests across
  // workers, letting one worker's cleanup delete another worker's in-flight
  // fixture users (intermittent 401s). File-level isolation keeps cleanup safe.
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        // Must run in dev (non-production) mode: the /api/test/setup fixture
        // endpoint that seeds authenticated users is disabled when
        // NODE_ENV=production, so `next start` would 401 every auth test.
        // The runner must still provide MONGODB_URI (a replica set, for
        // transactions), JWT_SECRET, and E2E_TEST_SECRET in the environment.
        command: `npm run dev -- --hostname 127.0.0.1 --port ${port}`,
        url: managedBaseURL,
        reuseExistingServer: !process.env.CI,
        // Cold `next dev` compiles the whole app on the first request; under the
        // parallel E2E load this can exceed 2 minutes on a fresh machine (and CI
        // is always a cold start). Give startup headroom so the first run isn't
        // failed by a server-boot timeout rather than a real regression.
        timeout: 180_000,
        env: {
          RATE_LIMIT_STORE: 'memory',
          RATE_LIMIT_DISABLED: '1',
          // Explicit opt-in required by /api/test/setup (in addition to a
          // non-production NODE_ENV and the E2E_TEST_SECRET header).
          E2E_TEST_ENDPOINTS: '1',
        },
      },
});
