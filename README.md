KOSTRY
======

Collaborative branching storytelling built with Next.js, React, TypeScript, and MongoDB.

## Current Auth Model

Kostry uses Google-only sign-in with first-party sessions.

Flow:
- The client renders Google Identity Services.
- Google returns an ID token after the user signs in.
- The backend verifies that token in `app/api/auth/google/route.ts`.
- Kostry creates or links the local user record in MongoDB.
- Kostry signs its own JWT session cookie and stores it as an HTTP-only cookie.
- All protected routes read and verify that cookie on the server.

Google handles identity verification only. Session management, JWT signing, cookie handling, user lookup, profile updates, moderation checks, and authorization are all handled by this codebase.

## Stack

- Next.js App Router
- React 19
- TypeScript
- MongoDB with Mongoose
- Tailwind CSS
- Google Identity Services

## Required Environment Variables

Create `.env.local` with:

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

Notes:
- `GOOGLE_CLIENT_ID` is used on the server to verify Google credentials.
- `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is used in the browser to render the Google sign-in button.
- Prefer `JWT_SECRET_ENCRYPTED` plus `AUTH_ENCRYPTION_KEY`.
- `JWT_SECRET` is only a fallback when you are not using the encrypted secret flow.

## Encrypting the JWT Secret

Use the included helper:

```bash
node scripts/encrypt-jwt-secret.mjs
```

That script outputs a value for `JWT_SECRET_ENCRYPTED` and the matching `AUTH_ENCRYPTION_KEY`.

## Google Cloud Setup

Create a Web OAuth client in Google Cloud and configure:

- Authorized JavaScript origins:
  - `http://localhost:3000`
  - your production origin

Set the same client ID in:

- `GOOGLE_CLIENT_ID`
- `NEXT_PUBLIC_GOOGLE_CLIENT_ID`

The default button does not require a Google client secret: the browser uses Google Identity Services and the backend verifies the returned ID token.

### Optional tap-or-swipe sign-in

The custom control supports tapping, keyboard activation, and dragging the Google logo toward the right-hand arrows. A completed gesture opens Google's authorization popup directly, without a second button. Canceled/short swipes do not log in, and popup errors allow retry.

It is disabled by default. To enable it, configure `GOOGLE_CLIENT_SECRET` for the existing Web OAuth client **only on the server**, then set `GOOGLE_SWIPE_LOGIN=1` and redeploy. Never prefix the secret with `NEXT_PUBLIC_` or paste it into source control. Google uses the calling page's origin for popup code exchange; verify your production domain in the Google OAuth client configuration. Test tap, swipe, cancellation, and keyboard login with a real account before rollout. If either setting is absent, the existing official Google button remains active.

The server exchanges a single-use code, verifies its ID token, and uses the existing account/session logic. It does not store or return Google access/refresh tokens. No new paid service is needed. To roll back, set `GOOGLE_SWIPE_LOGIN=0` and redeploy.

## Local Development

Install dependencies:

```bash
npm install
```

Run the app:

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

## Core Auth Files

- `app/api/auth/google/route.ts`: verifies Google credentials, creates or links users, issues session cookie
- `app/api/auth/me/route.ts`: returns current user and updates profile fields
- `app/api/auth/logout/route.ts`: revokes the session generation and clears the session cookie
- `components/auth/GoogleSignInButton.tsx`: renders Google Identity Services button
- `lib/auth/google.ts`: Google token verification helpers
- `lib/auth/session.ts`: session cookie helpers
- `lib/auth/token.ts`: JWT signing and verification with encrypted-secret support
- `lib/middleware/auth.ts`: loads authenticated user from the session cookie
- `lib/contexts/AuthContext.tsx`: client auth state
- `lib/models/User.ts`: user schema with `googleId`

## Useful Scripts

```bash
npm run dev
npm run build
npm run lint
npm run typecheck
npm run test:unit
npm run test:e2e
```

`test:e2e` checks the public pages against a server it starts. With
`E2E_AUTH_FLOWS=1` (CI sets it) it also signs in with a session minted from
`JWT_SECRET` and publishes, edits, comments and deletes an account. Those steps
write data, so only enable them against a throwaway database.

## Accounts and Moderation

- Users delete their own account in Settings (`DELETE /api/auth/me`). The user
  record is scrubbed, not removed: personal fields are cleared, sessions are
  revoked, and it is marked `moderation.status: 'disabled'` with
  `disabledReason: 'account_deleted'`, so their published work shows as
  "Anonymous".
- Comment authors can delete their comments; users with role `moderator` or
  `admin` can delete any comment. Replies are deleted with their parent.
- Browser crashes are logged server-side as `[client-error]` lines (search the
  Vercel runtime logs).
- Legal pages (`/terms`, `/privacy`, `/cookies`) use the contact address in
  `lib/site.ts` (`CONTACT_EMAIL`).

## Notes

- There is no local password login.
- There is no forgot-password flow.
- There is no SMTP mail auth flow.

If you see references to those systems elsewhere, they are stale and should be removed.

## Budget-conscious operation

- No Redis, Upstash, hosted analytics SDK, paid cache, or paid AI API is required. Rate limits reuse MongoDB; public read caching uses Next.js tagged caches.
- MongoDB must support transactions (a replica set). Preserve the database name that already holds your production data. Default connection pool: maximum 5, minimum 0.
- Optional CRAWLER_LOGGING=1 writes events to existing server logs; it is off by default. Persistent crawler counters are disabled.
- Existing hosting/database usage can still incur provider charges. Keep provider spending controls enabled; these changes do not guarantee unlimited free hosting.
- Use Node 24 (.nvmrc). E2E accepts only local MongoDB and a disposable database named kostry_e2e or kostry_e2e_*. E2E_REQUIRE_BUILD=1 requires production-build testing.
- See ENGINEERING_REVIEW.md for validation, deployment checks, and limitations.
