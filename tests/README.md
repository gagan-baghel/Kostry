# Playwright Mobile Tests

These tests run against the local dev server at `http://localhost:3000`.

## Setup
1. Install dependencies:
   - `npm install -D @playwright/test`
   - `npx playwright install`

## Run
- `npx playwright test`

## Notes
- Tests use Clerk test helpers to sign in and rely on the browser session cookies.
- Provide test user credentials via `TEST_USER_GAGAN_EMAIL`, `TEST_USER_GAGAN_PASSWORD`, `TEST_USER_STAN_EMAIL`, `TEST_USER_STAN_PASSWORD` if needed.
