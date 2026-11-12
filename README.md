KOSTRY
======

Collaborative branching storytelling built with Next.js, React, TypeScript, and MongoDB.

A story is a tree of chapters. The story's author writes the canonical path.
Readers either pitch a chapter (a merge request the author accepts into canon
or rejects into an alternate branch) or publish an alternate ("fan-fiction")
branch directly.

This is the only project document: setup, architecture, operations, and known
limits all live here.

## Stack

- Next.js App Router (16.4), React 19, TypeScript
- MongoDB with Mongoose (transactions, so a replica set is required)
- Tailwind CSS and Radix UI
- Google Identity Services for sign-in
- Hosted on Vercel; Node 24 (`.nvmrc`, `engines`)

## Architecture

- **Pages** are cached (ISR) and identical for every visitor. Personal state
  (likes, bookmarks, the signed-in user's own drafts, pending and archived
  chapters) is filled in by the browser from the API.
- **API handlers** in `app/api/**` authorize and validate every request.
  Shared helpers live in `lib/api/*` (transactions, errors, cursors, lookups).
- **Services** in `lib/services/*` hold the read paths (stories, chapters,
  catalogue) and the recommendation engine (For You, More like this, Who to
  follow). Ranking maths is pure and tested in `lib/utils/feed-ranking.ts`.
- **Caching**: public reads use `unstable_cache` with tags; every write purges
  the affected tags (`lib/cache-tags.ts`) and pings IndexNow in production.
- **Chapter numbering** (`lib/utils/branching.ts`): `chapterNumber` ("3",
  "3.1", "3.A") is a display label and can repeat across different parents.
  `branchId` is the unique key: `<parentId>:c<n>` or `<parentId>:f<n>`.
  Chapters created before 2026-10-25 keep their older label-shaped branchIds.
- **SEO**: sharded sitemaps, RSS (`/feed.xml`), JSON-LD on story and chapter
  pages, `/llms.txt`, and IndexNow.

## Auth Model

Kostry uses Google-only sign-in with first-party sessions.

1. The client renders Google Identity Services.
2. Google returns an ID token after the user signs in.
3. `app/api/auth/google/route.ts` verifies it (verified email required).
4. Kostry creates or links the local user. New usernames come from the Google
   display name, never the email, and are unique regardless of letter case.
5. Kostry signs its own JWT and sets it as an HTTP-only, SameSite=Lax cookie.
6. Protected routes verify that cookie on the server and check the user's
   `tokenVersion`, so logout and account deletion revoke every session.

Every API write also passes an Origin / Sec-Fetch-Site check (`proxy.ts`).
Google handles identity only; sessions, authorization, and moderation checks
are all in this codebase.

Core files:
- `app/api/auth/google/route.ts`: verifies credentials, creates or links users, issues the session cookie
- `app/api/auth/me/route.ts`: current user, profile updates, account deletion
- `app/api/auth/logout/route.ts`: revokes the session generation and clears the cookie
- `components/auth/GoogleSignInButton.tsx`: renders Google Identity Services
- `lib/auth/google.ts`: Google verification and username generation
- `lib/auth/session.ts`, `lib/auth/token.ts`: cookie and JWT helpers
- `lib/middleware/auth.ts`: loads the authenticated user from the cookie
- `lib/contexts/AuthContext.tsx`: client auth state

There is no password login, forgot-password flow, or SMTP mail flow.

## Environment Variables

Create `.env.local` (see `.env.example` for the full list with comments):

```env
MONGODB_URI=
MONGODB_DB=kostry_dev
JWT_SECRET_ENCRYPTED=
AUTH_ENCRYPTION_KEY=

# Optional fallback for local development only
JWT_SECRET=

GOOGLE_CLIENT_ID=
NEXT_PUBLIC_GOOGLE_CLIENT_ID=
```

- `MONGODB_DB` is required for production builds. Set it to the database that
  already holds your data; a new name points the deployment at an empty database.
- `GOOGLE_CLIENT_ID` verifies credentials on the server;
  `NEXT_PUBLIC_GOOGLE_CLIENT_ID` renders the button in the browser.
- Prefer `JWT_SECRET_ENCRYPTED` plus `AUTH_ENCRYPTION_KEY`; `JWT_SECRET` is a
  fallback. Generate the encrypted pair with `node scripts/encrypt-jwt-secret.mjs`.

## Google Cloud Setup

Create a Web OAuth client and add these Authorized JavaScript origins:
`http://localhost:3000` and your production origin. Put the same client ID in
`GOOGLE_CLIENT_ID` and `NEXT_PUBLIC_GOOGLE_CLIENT_ID`. The default button needs
no client secret.

### Optional tap-or-swipe sign-in

A custom control lets people tap, use the keyboard, or drag the Google logo to
open Google's authorization popup. The server accepts the code only from a
same-origin request carrying `X-Requested-With: XmlHttpRequest` (Google's
popup-mode CSRF check), exchanges it,
verifies the ID token, and reuses the normal account and session logic. It
never stores or returns Google access or refresh tokens.

After a sign-in, the control remembers the account's name and email in that
browser's `localStorage` (display data only) so it can show "Continue as …"
and pass the email to Google as `login_hint`, which skips the account chooser.
"Not you? Use another account" forgets it. A "Use the standard Google button"
link is always offered, so the custom control can never be a dead end.

It is off by default. To enable it, set `GOOGLE_CLIENT_SECRET` for the existing
Web OAuth client on the server only (never `NEXT_PUBLIC_`), set
`GOOGLE_SWIPE_LOGIN=1`, and redeploy. Test tap, swipe, cancel, and keyboard
login with a real account first; it has only been checked against a mocked
Google SDK. Roll back with `GOOGLE_SWIPE_LOGIN=0`.

## Local Development

```bash
npm install
```

```bash
npm run dev
```

Open `http://localhost:3000`. Other scripts:

```bash
npm run build
npm run lint
npm run typecheck
npm run test:unit
npm run test:e2e
```

`test:e2e` checks public pages against a server it starts. With
`E2E_AUTH_FLOWS=1` (CI sets it) it also signs in with a session minted from
`JWT_SECRET` and publishes, edits, comments, and deletes an account. It only
accepts a local MongoDB with a database named `kostry_e2e` or `kostry_e2e_*`.
`E2E_REQUIRE_BUILD=1` requires testing a production build.

If typecheck complains about deleted routes under `.next/`, delete `.next` and
rebuild; those are stale generated types.

## Accounts and Moderation

- Users delete their own account in Settings (`DELETE /api/auth/me`). The user
  record is scrubbed, not removed: personal fields are cleared, sessions are
  revoked, and it is marked `moderation.status: 'disabled'`, so their published
  work shows as "Anonymous".
- Comment authors can delete their comments; `moderator` and `admin` users can
  delete any comment. Replies are deleted with their parent.
- If a story's author is deleted or banned, new pitches to that story are
  refused (nobody could review them); alternate branches still work.
- Story authors can restore their archived stories from their own profile.
  Archived and pending chapters are listed for their authors in the branch map.
- Browser crashes are logged server-side as `[client-error]` lines (search the
  Vercel runtime logs).
- Legal pages (`/terms`, `/privacy`, `/cookies`) use `CONTACT_EMAIL` in `lib/site.ts`.

## Operations

- No Redis, paid cache, analytics SDK, or paid AI API is needed. Rate limits
  use MongoDB; public caching uses Next.js tagged caches.
- MongoDB pool defaults: max 5, min 0 (`MONGODB_MAX_POOL_SIZE`, `MONGODB_MIN_POOL_SIZE`).
- `CRAWLER_LOGGING=1` writes crawler visits to the server logs; off by default.
- CI (`.github/workflows/main.yml`) runs lint, typecheck, unit tests, a
  production build, and e2e against a throwaway replica set. An hourly workflow
  (`uptime.yml`) checks that production answers.
- `scripts/wipe-story-data.mjs` deletes story content. It dry-runs by default
  and refuses to delete without `--yes --confirm-db=<name>`.
- Hosting and MongoDB usage can still cost money; keep provider spending
  controls on.

## Deployment Checks

1. Back up and keep the existing production secrets and database name.
2. Before relying on the unique index for pending submissions, check for
   duplicate pending merge requests per (story, parent, submitter).
3. Enable `TRUST_PROXY=1` off Vercel only when your proxy overwrites forwarded
   client headers; otherwise unidentified clients share rate-limit buckets.
4. Verify real Google sign-in on the production domain after any auth change.

## Known Limits

- Read counts are approximate (deduplication is per server instance).
- Comment threads load every page at once; very large threads are heavy.
- Rate limits are per IP and cost one MongoDB write per request; many users
  behind one mobile-carrier IP share a limit.
- Case-insensitive username lookups can't use the username index efficiently;
  a case-insensitive (collation) unique index would fix that once existing data
  is checked for case-only duplicates.
- Content already downloaded by readers can't be recalled.
- Concurrency is covered by transactions and unique indexes plus targeted
  tests, not by exhaustive interleaving tests.

## Open Product Decisions

- Chapters are marked `isLocked` once continued, but edits are still allowed.
  Decide whether authors may rewrite a chapter others have built on.
- `moderation.status` `suspended` and `muted` are not enforced; only
  `disabled`, `banned`, and `loginBlocked` block a user.
- "Liked by @user" lines in the For You feed show a user's likes to their
  followers. `/privacy` now says so; remove the feature instead if likes
  should stay private.
- Reply and like notifications are defined but never sent, and notifications
  are never marked read.

## Change Log

- **2026-10-25**: next 16.4.3 (GHSA-2464-fhr4-w9xw, GHSA-p3m5-59mp-jv5r,
  GHSA-673q-mjm6-r5xr), zod 4.6.7 (GHSA-mrhx-c7xc-m3w5), vitest 4.1.12;
  `npm audit` reported 0 vulnerabilities (a snapshot, not a guarantee).
  Fixed chapter-number collisions that blocked new chapters with "Duplicate
  record"; case-insensitive unique usernames; usernames no longer derived from
  email; real username suggestions; author access to archived and pending
  content; real 404s for missing chapters; idempotent bookmarks; accurate
  "Paths" count; following-feed search filter; removed unused routes and
  dependencies; brought code comments, route headers, `.env.example` and the
  privacy page up to date.
- Earlier passes: removed Redis/Upstash and the analytics SDK; hardened JWT
  parsing, cross-origin checks, and cursor validation; transactional likes and
  counters; production-build e2e in CI; optional tap-or-swipe sign-in.
