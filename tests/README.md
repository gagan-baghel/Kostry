# Playwright Mobile Tests

These tests run against the local dev server at `http://localhost:3000`.

## Setup
1. Install dependencies:
   - `npm install -D @playwright/test`
   - `npx playwright install`

## Run
- `npx playwright test`

## Notes
- Tests use API login and set auth cookies (`kostry_token`, `kostry_csrf`) to avoid UI login.
- Test users are configured inside `tests/mobile.spec.ts`.
