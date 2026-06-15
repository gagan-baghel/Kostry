import { defineConfig } from '@playwright/test';

/**
 * Dedicated config for rate-limiting E2E. The main suite runs with
 * RATE_LIMIT_DISABLED=1 (so shared-IP test traffic doesn't trip per-IP limits),
 * which means the rate limiter itself is never exercised there. This config
 * boots a separate server with rate limiting ENABLED (in-memory store, no
 * external Upstash dependency) so we can assert the real 429 + Retry-After
 * contract through a live route.
 *
 * Runs on its own port, but shares the project's `.next/dev` lock — so it must
 * not run concurrently with the main playwright config (CI runs them as
 * sequential steps).
 */
const port = 3101;
const managedBaseURL = `http://127.0.0.1:${port}`;
const baseURL = process.env.PLAYWRIGHT_BASE_URL || managedBaseURL;

export default defineConfig({
  testDir: './tests/e2e-ratelimit',
  timeout: 30_000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  // No retries: the in-memory counter persists for the window, so a retry after
  // a 429 would still be limited. Each fresh server start resets the counter.
  retries: 0,
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: `npm run dev -- --hostname 127.0.0.1 --port ${port}`,
        url: managedBaseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        env: {
          // Rate limiting ENABLED (RATE_LIMIT_DISABLED intentionally unset),
          // backed by the in-memory store so the test needs no Upstash creds.
          RATE_LIMIT_STORE: 'memory',
        },
      },
});
