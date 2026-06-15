/**
 * Rate-limiting contract, exercised end-to-end against a server with rate
 * limiting ENABLED (see playwright.ratelimit.config.ts). The main E2E suite
 * disables rate limiting, so this is the only place the limiter actually runs
 * through a real HTTP route.
 *
 * The Upstash-Redis backend has dedicated logic coverage in
 * tests/unit/rate-limit-redis.test.ts (a live Upstash instance would be needed
 * to integration-test that specific store); here we prove the route-level
 * behaviour — the per-IP limit, the 429 status, and the Retry-After header —
 * via the in-memory store.
 */
import { expect, test } from '@playwright/test';

test('exceeding the auth rate limit returns 429 with a Retry-After header', async ({ request }) => {
  // POST /api/auth/google checks the rate limit (20 / 60s) before parsing the
  // body, so an empty payload returns 400 while under the limit and 429 once
  // the limit is exceeded.
  const LIMIT = 20;
  let limitedStatusSeen = false;
  let retryAfter: string | null = null;
  let allowedBefore = 0;

  for (let i = 0; i < LIMIT + 5; i += 1) {
    const res = await request.post('/api/auth/google', { data: {} });
    if (res.status() === 429) {
      limitedStatusSeen = true;
      retryAfter = res.headers()['retry-after'] ?? null;
      break;
    }
    // Under the limit the request is allowed through and rejected for the
    // missing credential — proving the limiter let it pass rather than block.
    expect(res.status()).toBe(400);
    allowedBefore += 1;
  }

  expect(limitedStatusSeen).toBe(true);
  // The limiter must allow roughly `limit` requests before blocking, not 0 or
  // unlimited — a sanity check that the window/counter actually works.
  expect(allowedBefore).toBeGreaterThanOrEqual(LIMIT - 1);
  expect(allowedBefore).toBeLessThanOrEqual(LIMIT);
  // A 429 must always carry a positive Retry-After so clients can back off.
  expect(retryAfter).toBeTruthy();
  expect(Number(retryAfter)).toBeGreaterThan(0);
});
