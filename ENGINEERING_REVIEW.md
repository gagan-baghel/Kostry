# Engineering review and closeout

## Scope and architecture

Repository-wide static review and targeted repairs, not an exhaustive audit of every line or dependency, a penetration test, or a guarantee of no undiscovered bugs. No production database operations, deployments, or paid-service provisioning were performed. The repair changes are prepared for a descriptive Git commit at the owner’s request.

Next.js App Router renders storytelling pages and exposes API handlers. React contexts/hooks manage client state. Handlers authorize and validate requests; services implement story/chapter traversal, recommendations, and engagement. Mongoose persists data in MongoDB. Google Identity Services tokens are verified server-side before issuing first-party HTTP-only JWT sessions. Tailwind and Radix provide presentation components.

Configuration: package.json/package-lock.json, .env.example, .nvmrc, next.config.mjs, eslint.config.mjs, vitest.config.ts, and .github/workflows/main.yml. MongoDB transactions require a replica set. Secrets belong in environment configuration, not source control.

## Completed changes

- Removed Redis/Upstash, unused hybrid caches, hosted analytics SDK, and unused dependency tooling. MongoDB handles shared rate limits; Next.js handles public data caching. Optional crawler logging needs no additional service and is off by default.
- Hardened JWT parsing, cross-origin mutation checks, JSON-object validation, and cursor validation. Logout revokes the token generation and preserves client state if revocation fails.
- Made likes and counters transactional with idempotent desired-state requests. Moved comment counter changes into transactions; strengthened read/comment visibility checks.
- Added a partial unique index against duplicate pending submissions and cycle detection for malformed trees.
- Corrected account-specific client cleanup, identity/content cache invalidation, service-worker cache ownership, and private response cache controls.
- Fixed comment pagination/loading, explicit unvotes, StrictMode read tracking, and recommendation fallback pagination. Replaced repeated ancestor queries with existing graph traversal.
- Hardened destructive utility confirmation and added production-build E2E to CI.
- Matched the Google sign-in button to the dark UI, isolated its iframe color scheme, added responsive sizing and script-load failure feedback, and tested resize cleanup.

## Validation

- TypeScript and ESLint passed.
- Unit tests: 31 files, 173 tests passed.
- Production build passed against isolated local MongoDB.
- Production E2E passed with authenticated flows enabled: publishing/editing, concurrent likes/unlikes, comment counters/pagination, withdrawn-content cache checks, request rejection, rate limiting, and account deletion/anonymization.
- One public case-insensitive-author smoke check was skipped: the initially empty database had no suitable visible author.
- Fresh npm audit reported zero vulnerabilities in the final dependency graph. Advisory results are a snapshot, not a security guarantee.

## Deployment checks and remaining limits

1. Inspect existing pending merge requests for duplicate (story, targetParent, submitter) groups before deploying the new unique index. Resolve duplicates deliberately and verify index creation. No production data inspection or migration was performed.
2. Preserve production secrets and the existing database name; back up before rollout. Enable proxy trust only when ingress overwrites forwarded client headers. Otherwise unidentified clients share rate-limit buckets.
3. Google button presentation was visually checked in the local production build at desktop and 375px mobile widths, without horizontal overflow. Real Google authentication remains unverified: the temporary localhost origin is not authorized for the production client. Production provider values and sustained load were not tested. Authenticated E2E uses a locally minted test session.
4. Read counts remain approximate: short deduplication is process-local, so multiple instances/restarts can count a read again. Do not use them for billing.
5. Loading every comment page fixes missing replies but large threads can still use substantial bandwidth/memory. Incremental UI loading remains a future scaling improvement.
6. Content already downloaded by readers cannot be remotely recalled; cache safeguards only reduce subsequent stale storage.
7. All possible workflow interleavings, including reply creation during parent deletion, are not exhaustively verified. Tests cover specific regressions rather than every concurrency case.
8. Hosting and MongoDB can still incur usage charges. No additional paid service is required; manage provider quotas/spending controls separately.

The UI design is unchanged. This closes the current repair pass; deployment checks remain explicit rather than being silently applied to live data.

## Optional tap-or-swipe follow-up

Added a custom Google control with a draggable logo, directional chevrons, tap and keyboard alternatives, canceled-gesture handling, and popup-error recovery. The optional authorization-code route validates same-origin popup requests, exchanges the code server-side, verifies the returned ID token, and reuses the existing account/session flow. Tokens from the exchange are not persisted or sent to the browser.

Local validation: 191 unit tests passed across 34 files, plus TypeScript and lint. The mobile layout and tap/swipe/keyboard interactions were checked with a mocked Google SDK; this is not proof of a successful real OAuth exchange. No database was connected during this UI check.

Activation requires the server-only GOOGLE_CLIENT_SECRET for the existing Google Web OAuth client and GOOGLE_SWIPE_LOGIN=1, followed by a deployment and real-account verification. Without both settings the official Google button remains active. No production secret or feature flag was changed by this implementation.
