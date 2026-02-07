KOSTRY ENGINEERING DOCUMENTATION
================================
Version: 2026-02-06
Owner: Kostry Engineering
Scope: Complete repository reverse-engineering and operational guide

--------------------------------------------------------------------------------
TABLE OF CONTENTS
--------------------------------------------------------------------------------
1. Product Overview
2. Architecture Summary
3. Runtime Data Flow
4. Directory Structure
5. Database Models and Indexes
6. Authentication and Authorization
7. API Surface and Behavior
8. Core Algorithms and Domain Rules
9. Frontend Architecture
10. State Management
11. Performance Optimizations
12. Security Posture and Risks
13. Technical Debt and Known Gaps
14. File-by-File Breakdown
15. Sequence Diagrams (ASCII)
16. Onboarding Guide

--------------------------------------------------------------------------------
1. PRODUCT OVERVIEW
--------------------------------------------------------------------------------
Kostry is a collaborative storytelling platform that treats each chapter as a node
in a branching graph. The primary product promise is that every reader can become
an author, while original story owners maintain canonical authority over their
stories. The system supports two main outcomes for contributions:

1. Canonical chapters approved by the branch owner
2. Fan-fiction chapters published immediately or after rejection

The core user journeys include:

1. Discover stories and chapters via feed and explore surfaces
2. Read chapters in a dedicated reader view with branch navigation
3. Contribute new chapters either as merge requests or fan-fiction
4. Review and accept or reject merge requests
5. Follow other writers and receive notifications

The implemented product features match this scope. There is no full tree graph
visualization with graph rendering; instead, the universe is navigated using a
step-by-step tree explorer UI.

--------------------------------------------------------------------------------
2. ARCHITECTURE SUMMARY
--------------------------------------------------------------------------------
Frameworks and runtime:

1. Next.js App Router (server components and API routes)
2. React 19
3. TypeScript
4. MongoDB with Mongoose
5. Clerk for authentication
6. Tailwind CSS 4 and Radix UI

Architecture style:

1. Monolithic Next.js app combining UI and API routes
2. Server-side API routes in `app/api` using Mongoose models in `lib/models`
3. Client-side state via React Context + local component state
4. Minimal shared service layer in `lib/services` for engagement updates
5. Lightweight caching in memory (per process)

Key design decisions and tradeoffs:

1. API routes are directly coupled to Mongoose models. This yields speed of
   implementation but reduces separation of concerns and testability.
2. Branch numbering is handled centrally in `lib/utils/branching.ts` with atomic
   counters on parent chapters. This avoids races but requires transaction usage
   and strong index constraints.
3. Reads and rate limits are stored either in MongoDB or in-process memory based
   on environment flags. This simplifies setup, but limits scalability when the
   app scales horizontally.

What breaks if removed:

1. Removing `lib/mongodb.ts` breaks all API routes and any server component that
   relies on database access (sitemap, metadata generation, etc.).
2. Removing `lib/utils/branching.ts` breaks chapter creation and merge workflows
   because canonical and fan-fiction numbering depends on it.
3. Removing `AuthProvider` in `components/providers/AppProviders.tsx` breaks
   authentication state for all client-side pages.
4. Removing `lib/services/EngagementService.ts` breaks likes, bookmarks, and
   read counters and causes the UI to show stale or incorrect engagement data.

--------------------------------------------------------------------------------
3. RUNTIME DATA FLOW
--------------------------------------------------------------------------------
This section describes how requests move through the system.

3.1 Story Feed (Home/Explore)

1. Client requests `GET /api/stories` with filters.
2. API resolves author filters, builds query, executes optimized `find` with
   `lean()` and `select()` and populates author.
3. If authenticated, engagement flags (likes, bookmarks) are batch-loaded via
   `EngagementService.getEngagementFlags`.
4. Client renders `StoryCard` list with engagement states and load-more
   pagination using a cursor.

3.2 Story Detail

1. Server component `app/stories/[slug]/page.tsx` fetches story and chapters via
   internal API calls.
2. Story and chapter list are grouped client-side to show branch sets per
   base chapter number.
3. Story actions (like, bookmark, share) are handled by `StoryActionsClient`.

3.3 Chapter Reader

1. Server component `app/stories/[slug]/chapters/[chapterSlug]/page.tsx` calls
   `GET /api/chapters/:id`.
2. Chapter response includes chapter, parent, story, and child branches.
3. Client-side `ChapterContentClient` binds engagement actions and read tracking.
4. The navigation side panel and mobile bottom sheet show canonical and fan
   branches, with promotion controls for story authors.

3.4 Contribute Chapter

1. Client form posts to `POST /api/chapters`.
2. For story author, it creates canonical chapter directly.
3. For non-author:
   a. Submit merge request (pending) if `submitForMerge` is true
   b. Otherwise create fan-fiction branch immediately
4. Branch counters and chapter numbering are assigned inside MongoDB
   transactions to prevent races.

--------------------------------------------------------------------------------
4. DIRECTORY STRUCTURE
--------------------------------------------------------------------------------
Top-level structure:

1. `app`           Next.js App Router pages and API routes
2. `components`    Reusable UI components and feature modules
3. `hooks`         Client hooks for engagement, reads, debouncing, chapters
4. `lib`           Models, services, utils, contexts, theme tokens
5. `public`        Static assets
6. `scripts`       Maintenance scripts for data integrity
7. `tests`         Playwright tests

--------------------------------------------------------------------------------
5. DATABASE MODELS AND INDEXES
--------------------------------------------------------------------------------
All models live in `lib/models` and are Mongoose schemas.

5.1 Story

Fields:

1. `title`, `slug`, `description`, `genre`, `tags`, `coverImage`
2. `author` (User reference)
3. `status` (draft, published, archived)
4. `collaborationSettings` (allowContributions, requireApproval, allowedContributors)
5. `stats` (totalChapters, totalBranches, totalReads, totalLikes)

Indexes:

1. `slug` unique
2. `author + status`
3. `genre`
4. `status + createdAt`
5. Text index on title + description
6. Compound indexes for trending and filtered feeds

5.2 Chapter

Fields:

1. `story`, `author`, `branchOwner`, `parentChapter`
2. `title`, `titleNormalized`, `slug`, `content`
3. `chapterNumber`, `baseChapterNumber`, `branchId`
4. `branchType` (canonical, fanfiction, pending, rejected)
5. `isLocked`, `canonicalBranchCounter`, `fanfictionBranchCounter`
6. `rejectionMetadata` (rejectedAt, rejectedBy, reason)
7. `stats` (likes, reads, comments, continuations)

Indexes:

1. Unique: `(story, branchId)`
2. Unique: `(story, slug)`
3. Unique: `(story, parentChapter, titleNormalized)`
4. `(story, baseChapterNumber)`
5. `(story, chapterNumber)`
6. `(story, parentChapter)`
7. `(parentChapter)`
8. `(author)`
9. `(branchType)`
10. `(story, branchType, createdAt)`
11. `(story, baseChapterNumber, branchType)`

Important consistency rules:

1. The unique indexes enforce no duplicate branch IDs or slugs per story.
2. `titleNormalized` prevents duplicate titles under a parent chapter.
3. Branch counters on parents must be updated atomically to prevent duplicate
   canonical or fan-fiction numbering.

5.3 User

Fields:

1. `clerkUserId`, `username`, `email`, `displayName`
2. `password` (deprecated if Clerk owns auth)
3. `role`, `bio`, `avatar`, `location`, `website`
4. `achievements`, `passwordChangedAt`

Indexes:

1. Unique: `clerkUserId`
2. Unique: `username`
3. Unique: `email`

5.4 MergeRequest

Fields:

1. `story`, `chapter`, `targetParent`, `submitter`
2. `status` (pending, accepted, rejected, self-published)
3. `reviewNotes`, `qualityScore`, `communityVotes`

Indexes:

1. `(story, status)`
2. `(submitter, status)`
3. `(targetParent)`
4. `(status, createdAt)`

5.5 Comment

Fields:

1. `targetType` (story, chapter, comment)
2. `targetId`, `author`, `content`, `parentComment`, `likes`

Indexes:

1. `(targetType, targetId, createdAt)`
2. `(author)`
3. `(parentComment)`
4. `(targetId, parentComment)`
5. `(targetId, createdAt)`

5.6 Like

Fields:

1. `user`, `targetType` (chapter, story), `target`
2. Legacy `chapter` field for backward compatibility

Indexes:

1. Unique `(user, targetType, target)`
2. `(target, targetType)`
3. Legacy `(user, chapter)` and `(chapter)`
4. `(target, createdAt)`
5. `(user, targetType, createdAt)`

5.7 Bookmark

Fields:

1. `user`, `targetType` (Chapter, Story), `target`

Indexes:

1. Unique `(user, targetType, target)`
2. `(user, targetType)`
3. `(target, targetType)`
4. `(target, createdAt)`
5. `(user, createdAt)`

5.8 Follow

Fields:

1. `follower`, `following`

Indexes:

1. Unique `(follower, following)`
2. `(following)`
3. `(follower)`
4. `(follower, createdAt)`
5. `(following, createdAt)`

5.9 Notification

Fields:

1. `user`, `type`, `title`, `message`, `read`
2. `metadata` with optional entity references

Indexes:

1. `(user, read, createdAt)`
2. `(createdAt)`
3. `(user, type, createdAt)`

5.10 RateLimit

Fields:

1. `key`, `count`, `resetAt`, `expiresAt`

Indexes:

1. Unique `key`
2. TTL index on `expiresAt`

5.11 ReadDedupe

Fields:

1. `key`, `expiresAt`

Indexes:

1. Unique `key`
2. TTL index on `expiresAt`

--------------------------------------------------------------------------------
6. AUTHENTICATION AND AUTHORIZATION
--------------------------------------------------------------------------------
Authentication is handled by Clerk.

Server-side:

1. `lib/middleware/auth.ts` wraps Clerk’s `auth()` to verify session.
2. The primary user record is stored in MongoDB, keyed by `clerkUserId`.
3. `GET /api/auth/me` synchronizes missing users from Clerk, creates user
   document if necessary, and returns a slimmed profile.

Client-side:

1. `AuthContext` uses Clerk hooks and `/api/auth/me` to hydrate current user.
2. Login, signup, and password reset are handled via Clerk SDK calls.

Authorization model:

1. Only the story author can update or archive a story.
2. Only the branch owner can accept or reject merge requests.
3. Non-authors are constrained by `collaborationSettings`.
4. Pending chapters are visible only to the submitter and story author.

--------------------------------------------------------------------------------
7. API SURFACE AND BEHAVIOR
--------------------------------------------------------------------------------
All routes are App Router API handlers in `app/api`.

7.1 Auth

1. `GET /api/auth/me` returns or creates the authenticated user profile
2. `PUT /api/auth/me` updates user profile fields
3. `POST /api/auth/login` deprecated (Clerk only)
4. `POST /api/auth/signup` deprecated (Clerk only)
5. `POST /api/auth/logout` no-op message
6. `GET /api/auth/csrf` returns null token

7.2 Stories

1. `GET /api/stories` list stories with filters, pagination, engagement flags
2. `POST /api/stories` create story + Chapter 1
3. `GET /api/stories/:id` get story by id or slug
4. `PUT /api/stories/:id` update story (author only)
5. `DELETE /api/stories/:id` archive if branches exist, else delete
6. `GET /api/stories/trending` top 4 trending stories
7. `GET /api/stories/:id/chapters` list story chapters by view mode
8. `GET /api/stories/:id/universe` return chapters for universe explorer

7.3 Chapters

1. `POST /api/chapters` create chapter (canonical, pending, or fan-fiction)
2. `GET /api/chapters/:id` get chapter + child branches
3. `POST /api/chapters/:id/promote` promote fan-fiction to canonical (author)
4. `GET /api/chapters/recent` recent chapters feed, supports following filter
5. `GET /api/chapters/validate-title` uniqueness check under parent

7.4 Merge Requests

1. `GET /api/merge-requests` list merge requests (incoming or outgoing)
2. `POST /api/merge-requests/:id/accept` accept and canonicalize pending chapter
3. `POST /api/merge-requests/:id/reject` reject and publish as fan-fiction

7.5 Engagement

1. `POST /api/likes` toggle like for story or chapter
2. `DELETE /api/likes` remove like
3. `GET /api/likes/check` single-like status (not for feeds)
4. `POST /api/bookmarks` toggle bookmark
5. `DELETE /api/bookmarks` remove bookmark
6. `GET /api/bookmarks` list bookmarks with pagination
7. `GET /api/bookmarks/check` single bookmark status

7.6 Comments

1. `GET /api/comments` fetch comments for a story, chapter, or comment
2. `POST /api/comments` create comment (rate limited)

7.7 Reads

1. `POST /api/reads` increment read counters with deduplication

7.8 Users and Social

1. `GET /api/users/search` search by username or display name
2. `GET /api/users/suggested` suggested users (cached)
3. `GET /api/users/username-check` username availability and suggestions
4. `GET /api/users/:username` profile and stats
5. `POST /api/users/:username/follow` follow or unfollow
6. `GET /api/users/:username/followers` list followers
7. `GET /api/users/:username/following` list following
8. `GET /api/users/:username/contributions` all contributions
9. `GET /api/users/:username/published-works` published contributions

7.9 Notifications

1. `GET /api/notifications` list notifications with cursor
2. `DELETE /api/notifications` clear notifications

7.10 Health

1. `GET /api/health` returns DB connectivity status

--------------------------------------------------------------------------------
8. CORE ALGORITHMS AND DOMAIN RULES
--------------------------------------------------------------------------------
8.1 Branch Numbering

Rules in `lib/utils/branching.ts`:

1. Canonical children increment `canonicalBranchCounter` on parent.
2. First canonical child continues the timeline (no decimal suffix).
3. Subsequent canonical children use `.1`, `.2`, etc.
4. Fan-fiction children increment `fanfictionBranchCounter` and use letters
   (A, B, C, ... AA, AB, etc.).
5. Suffix preservation keeps the branch lineage consistent across timelines.

8.2 Canonical Promotion

1. When a story author extends a fan-fiction branch, the lineage is promoted to
   canonical, but authorship is preserved.
2. Only the direct ancestor path is promoted; siblings remain unchanged.
3. Notifications are sent on best-effort basis without blocking promotion.

8.3 Merge Request Lifecycle

1. Pending chapters are created with temporary IDs and slugs.
2. Accepting a merge request assigns canonical numbering and updates slug.
3. Rejecting a merge request publishes as fan-fiction and creates metadata.

8.4 Read Deduplication

1. Reads are deduped per IP per target in a 60 second TTL window.
2. Deduplication is stored in MongoDB or in-memory based on environment.
3. Story reads are also incremented when chapters are read, with story-level
   dedupe applied.

--------------------------------------------------------------------------------
9. FRONTEND ARCHITECTURE
--------------------------------------------------------------------------------
The frontend is organized around feature-oriented components, with server
components for data fetching and client components for interactivity.

Key patterns:

1. Server components fetch data via internal API routes.
2. Client components use `useAuth`, `useEngagement`, `useReadTracking`.
3. Mobile-first layout with `MainLayout` and `MobileBottomNav`.
4. Visual theming is controlled by CSS variables in `app/globals.css`.

Notable UI surfaces:

1. Home feed with For You and Following tabs
2. Explore with filters and people search
3. Story detail page with grouped chapter list
4. Chapter reader with navigation and discussion
5. Merge request dashboard for reviewers
6. Profile page with stories, contributions, and published works

--------------------------------------------------------------------------------
10. STATE MANAGEMENT
--------------------------------------------------------------------------------
State is intentionally minimal and client-side.

1. `AuthContext` stores user and auth state.
2. `FollowContext` stores follow relationships and optimistic updates.
3. `useEngagement` provides optimistic likes/bookmarks and share behavior.
4. `useReadTracking` records read events with session dedupe.

There is no global store like Redux or Zustand. Most data is derived from API
responses and cached lightly in memory.

--------------------------------------------------------------------------------
11. PERFORMANCE OPTIMIZATIONS
--------------------------------------------------------------------------------
Server-side:

1. Mongoose `lean()` and `select()` for reduced payloads.
2. Query batching for engagement flags.
3. Indexes on all high-frequency query paths.
4. In-memory LRU caching for trending and suggested users.
5. Cursor-based pagination for feed-like endpoints.

Client-side:

1. Dynamic imports for non-critical components.
2. React memoization for heavy list components.
3. IntersectionObserver for infinite scroll.
4. Content visibility optimizations in `app/globals.css`.

Build and runtime:

1. Webpack splitChunks configuration in `next.config.mjs`.
2. Experimental Next.js optimizations enabled.

--------------------------------------------------------------------------------
12. SECURITY POSTURE AND RISKS
--------------------------------------------------------------------------------
Current security posture is acceptable for a prototype but has notable gaps.

Key risks:

1. CSRF protections are stubbed out in `lib/utils/csrf.ts`. Server-side
   `csrfGuard` is a no-op. If Clerk cookies are used across subdomains, CSRF is
   still a risk. This is acceptable only if Clerk’s session cookie policies are
   strict and SameSite settings are validated.
2. API routes trust Clerk authentication but do not always enforce fine-grained
   authorization (for example, some public routes may be too permissive).
3. `typescript.ignoreBuildErrors` in `next.config.mjs` can allow regressions
   to ship in production.
4. `proxy.ts` contains Clerk middleware but is not named `middleware.ts`, which
   means it is not executed by Next.js. If Clerk middleware is required in
   production, this is a deployment risk.

--------------------------------------------------------------------------------
13. TECHNICAL DEBT AND KNOWN GAPS
--------------------------------------------------------------------------------
This section is explicit and opinionated. Addressing these will significantly
increase correctness and scalability.

1. `lib/theme/spacing.ts` imports `./tokens`, but `tokens.ts` does not exist.
   This is a build-time failure waiting to happen if the import is evaluated.
2. `Chapter` schema interface does not include `stats.comments` but the schema
   defines it. Types and schema are out of sync.
3. `ChapterSchema.statics.getNextFanfictionBranchId` references `independent`
   branchType which is not in the enum. Several places in the code sanitize or
   reference this legacy value.
4. `Bookmark` uses capitalized target types `Story` and `Chapter`, while `Like`
   uses lowercase. This leads to mixed logic in engagement utilities and manual
   normalization logic in API routes.
5. Some API handlers use `cache: 'no-store'` and `force-dynamic` in pages. This
   is safe but removes the benefits of static rendering for mostly public pages.
6. No server-side rate limiting for likes/bookmarks. Only reads and comments are
   rate-limited.
7. No validation is enforced for story updates beyond basic field presence.
8. The notification system is best-effort and can silently fail without retries.

--------------------------------------------------------------------------------
14. FILE-BY-FILE BREAKDOWN
--------------------------------------------------------------------------------
This section lists every file and its responsibility.

Top-level

1. `README.md` This document
2. `package.json` Scripts and dependencies
3. `package-lock.json` Dependency lockfile
4. `next.config.mjs` Next.js configuration and optimizations
5. `tsconfig.json` TypeScript compiler config
6. `eslint.config.mjs` ESLint config
7. `postcss.config.mjs` PostCSS configuration
8. `next-env.d.ts` Next.js TypeScript types
9. `proxy.ts` Clerk middleware configuration (not auto-loaded by Next)
10. `codebase.txt` Repository notes
11. `playwright.config.ts` Playwright test config
12. `playwright.chromium.config.ts` Alternative Playwright config

App Router

1. `app/layout.tsx` Root layout, providers, global metadata
2. `app/globals.css` Tailwind theme and global styles
3. `app/page.tsx` Home page wrapper
4. `app/explore/page.tsx` Explore page with search and filters
5. `app/create/page.tsx` Story creation wizard
6. `app/bookmarks/page.tsx` Bookmarks list
7. `app/notifications/page.tsx` Notifications list
8. `app/login/page.tsx` Clerk login form
9. `app/signup/page.tsx` Clerk signup flow
10. `app/forgot-password/page.tsx` Clerk password reset flow
11. `app/profile/[username]/page.tsx` User profile page
12. `app/settings/profile/page.tsx` Profile settings page
13. `app/dashboard/merge-requests/page.tsx` Merge request dashboard
14. `app/stories/[slug]/page.tsx` Story detail page
15. `app/stories/[slug]/chapters/[chapterSlug]/page.tsx` Chapter reader
16. `app/stories/[slug]/contribute/page.tsx` Chapter contribution form
17. `app/stories/[slug]/universe/page.tsx` Universe tree explorer
18. `app/privacy/page.tsx` Privacy policy
19. `app/terms/page.tsx` Terms of service
20. `app/cookies/page.tsx` Cookie policy
21. `app/sso-callback/page.tsx` Clerk OAuth callback
22. `app/robots.ts` Robots.txt
23. `app/sitemap.ts` Dynamic sitemap

API Routes

1. `app/api/auth/me/route.ts` User sync and profile update
2. `app/api/auth/login/route.ts` Deprecated
3. `app/api/auth/signup/route.ts` Deprecated
4. `app/api/auth/logout/route.ts` Clerk logout message
5. `app/api/auth/csrf/route.ts` CSRF token endpoint
6. `app/api/stories/route.ts` Stories list and create
7. `app/api/stories/[id]/route.ts` Story read/update/delete
8. `app/api/stories/trending/route.ts` Trending stories
9. `app/api/stories/[id]/chapters/route.ts` Story chapter list
10. `app/api/stories/[id]/universe/route.ts` Story universe data
11. `app/api/chapters/route.ts` Chapter creation
12. `app/api/chapters/[id]/route.ts` Chapter read
13. `app/api/chapters/[id]/promote/route.ts` Promote fan-fiction
14. `app/api/chapters/recent/route.ts` Recent chapters feed
15. `app/api/chapters/validate-title/route.ts` Title uniqueness check
16. `app/api/merge-requests/route.ts` Merge request list
17. `app/api/merge-requests/[id]/accept/route.ts` Accept merge
18. `app/api/merge-requests/[id]/reject/route.ts` Reject merge
19. `app/api/comments/route.ts` Comments read/create
20. `app/api/likes/route.ts` Like toggle
21. `app/api/likes/check/route.ts` Like status
22. `app/api/bookmarks/route.ts` Bookmark toggle and list
23. `app/api/bookmarks/check/route.ts` Bookmark status
24. `app/api/reads/route.ts` Read tracking
25. `app/api/users/search/route.ts` User search
26. `app/api/users/suggested/route.ts` Suggested users
27. `app/api/users/username-check/route.ts` Username availability
28. `app/api/users/[username]/route.ts` Profile data
29. `app/api/users/[username]/follow/route.ts` Follow toggle
30. `app/api/users/[username]/followers/route.ts` Followers list
31. `app/api/users/[username]/following/route.ts` Following list
32. `app/api/users/[username]/contributions/route.ts` Contributions list
33. `app/api/users/[username]/published-works/route.ts` Published works list
34. `app/api/notifications/route.ts` Notifications list and clear
35. `app/api/health/route.ts` DB health check

Components

1. `components/layout/MainLayout.tsx` Core layout with sidebars
2. `components/layout/SidebarLeft.tsx` Main navigation
3. `components/layout/SidebarRight.tsx` Trending and suggestions
4. `components/layout/MobileBottomNav.tsx` Mobile nav
5. `components/layout/MobileMenu.tsx` Mobile menu and provider
6. `components/layout/DbHealthBanner.tsx` DB outage banner
7. `components/home/HomeContent.tsx` Home feed content
8. `components/home/HomeTabs.tsx` For You/Following tabs
9. `components/stories/StoryList.tsx` Story list with infinite scroll
10. `components/stories/StoryCard.tsx` Story card rendering
11. `components/stories/StoryActionsClient.tsx` Story engagement
12. `components/stories/ChapterContent.tsx` Chapter reader markup
13. `components/stories/ChapterContentClient.tsx` Chapter engagement
14. `components/stories/ChapterSidebar.tsx` Desktop navigation panel
15. `components/stories/ChapterSidebarClient.tsx` Sidebar wiring
16. `components/stories/ChapterActions.tsx` Like/comment/share buttons
17. `components/stories/ActionButton.tsx` Action button control
18. `components/stories/NavigationBottomSheet.tsx` Mobile navigation
19. `components/stories/NavigationFAB.tsx` Mobile nav trigger
20. `components/comments/CommentThread.tsx` Comments list and tree
21. `components/comments/CommentForm.tsx` Comment form
22. `components/comments/ThreadedComment.tsx` Threaded comment node
23. `components/explore/WhoToFollow.tsx` Suggestions widget
24. `components/profile/ContributionCard.tsx` Contribution list card
25. `components/profile/UserListModal.tsx` Followers/following modal
26. `components/providers/AppProviders.tsx` Provider composition
27. `components/providers/QueryProvider.tsx` React Query provider
28. `components/PerformanceOptimizations.tsx` Resource hints
29. `components/ErrorBoundary.tsx` Error boundary
30. `components/skeletons/*` Loading skeletons
31. `components/ui/*` Radix UI wrappers and primitives

Hooks

1. `hooks/useEngagement.ts` Like/bookmark/share
2. `hooks/useReadTracking.ts` Read tracking
3. `hooks/useChapter.ts` Chapter loader
4. `hooks/use-debounce.ts` Debounced value hook

Lib

1. `lib/mongodb.ts` Database connection
2. `lib/models/*` Mongoose schemas
3. `lib/services/EngagementService.ts` Stats and engagement
4. `lib/utils/branching.ts` Branch numbering and promotion
5. `lib/utils/slugify.ts` Slug utility
6. `lib/utils/normalize-title.ts` Title normalization
7. `lib/utils/unicode.ts` Unicode normalization
8. `lib/utils/csrf.ts` CSRF helpers (stub)
9. `lib/middleware/auth.ts` Clerk auth helper
10. `lib/cache.ts` LRU caches
11. `lib/rate-limit.ts` Rate limiting
12. `lib/read-dedupe.ts` Read dedupe
13. `lib/api/validation.ts` Input validation helpers
14. `lib/api/handle-api-error.ts` API error normalization
15. `lib/contexts/AuthContext.tsx` Auth state
16. `lib/contexts/FollowContext.tsx` Follow state
17. `lib/site.ts` Site URL helpers
18. `lib/types/*` Shared client types
19. `lib/theme/branding.ts` Branding tokens
20. `lib/theme/spacing.ts` Spacing tokens

Scripts

1. `scripts/backfill-title-normalized.js` Backfill normalized titles
2. `scripts/check-chapter-uniqueness.js` Validate uniqueness constraints
3. `scripts/reconcile-stats.js` Recompute story stats

Tests

1. `tests/README.md` Test instructions
2. `tests/global.setup.ts` Clerk test setup
3. `tests/mobile.spec.ts` Mobile UI and API smoke tests

Public Assets

1. `public/icon.svg` Primary icon
2. `public/icon-dark-32x32.png` Dark icon
3. `public/icon-light-32x32.png` Light icon
4. `public/apple-icon.png` Apple icon
5. `public/placeholder-*` Placeholders

--------------------------------------------------------------------------------
15. SEQUENCE DIAGRAMS (ASCII)
--------------------------------------------------------------------------------
15.1 Create Story

User -> UI: Fill story form + Chapter 1
UI -> API POST /api/stories: title, description, chapter data
API -> DB: Create Story
API -> DB: Create Chapter 1
API -> UI: Story response
UI -> Router: Navigate to /stories/:slug

15.2 Submit Merge Request

User -> UI: Write chapter and submit for merge
UI -> API POST /api/chapters: submitForMerge=true
API -> DB: Create pending Chapter
API -> DB: Create MergeRequest
API -> UI: Merge request response

15.3 Accept Merge Request

Author -> UI: Accept
UI -> API POST /api/merge-requests/:id/accept
API -> DB: Transaction
DB -> API: Increment canonical branch counter
DB -> API: Update chapter to canonical, set slug
DB -> API: Update story stats and parent chapter
API -> UI: Success

15.4 Reject Merge Request

Author -> UI: Reject
UI -> API POST /api/merge-requests/:id/reject
API -> DB: Transaction
DB -> API: Increment fan-fiction branch counter
DB -> API: Update chapter to rejected + metadata
DB -> API: Update story stats and parent chapter
API -> UI: Success

15.5 Read Tracking

Reader -> UI: Open chapter
UI -> API POST /api/reads
API -> DB: Check dedupe, increment chapter stats
API -> DB: Increment story stats if dedupe allows
API -> UI: Acknowledge

--------------------------------------------------------------------------------
16. ONBOARDING GUIDE
--------------------------------------------------------------------------------
16.1 Prerequisites

1. Node.js 18+
2. MongoDB (Atlas or local)
3. Clerk account with app credentials

16.2 Environment Variables

1. `MONGODB_URI` required
2. `CLERK_SECRET_KEY` required
3. `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` required
4. `NEXT_PUBLIC_SITE_URL` optional, used for sitemap and metadata

16.3 Install and Run

1. `npm install`
2. `npm run dev`
3. Open `http://localhost:3000`

16.4 Test

1. `npm run test:e2e` runs Playwright mobile tests

16.5 Data Integrity Scripts

1. `npm run backfill:title-normalized`
2. `npm run check:chapter-uniqueness`
3. `npm run reconcile:stats`

16.6 Operational Notes

1. The app uses in-memory caches for trending and suggested users. These are
   per-process and should be replaced with Redis for multi-instance deployments.
2. Ensure Clerk domains and redirect URLs match your environment to avoid login
   issues.
3. The use of `typescript.ignoreBuildErrors` should be removed for production
   quality.

--------------------------------------------------------------------------------
END OF DOCUMENT
--------------------------------------------------------------------------------





TODO- 
Resume reading that’s perfect.